import { randomInt } from "crypto";
import { evaluateSlot, loadDayContext, minutesToTimeString, resolveBuffer, resolveDuration, timeStringToMinutes } from "@/lib/services/availabilityEngine";
import { touchDayGuards } from "@/lib/services/dayGuard";
import prisma from "@/server/db/prismadb";
import crypto from "crypto";
import { PackageComponentType, StorePackageType } from "@prisma/client";
import type { PackagePurchaseSnapshot } from "./packagePricing";

function generateVoucherCode(): string {
  return `PKG-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function computeNextRenewalDate(from: Date, interval?: string | null): Date | null {
  if (!interval) return null;
  const next = new Date(from);
  switch (interval.toUpperCase()) {
    case "DAILY":
      next.setDate(next.getDate() + 1);
      return next;
    case "WEEKLY":
      next.setDate(next.getDate() + 7);
      return next;
    case "MONTHLY":
      next.setMonth(next.getMonth() + 1);
      return next;
    case "QUARTERLY":
      next.setMonth(next.getMonth() + 3);
      return next;
    case "YEARLY":
      next.setFullYear(next.getFullYear() + 1);
      return next;
    default:
      return null;
  }
}

/**
 * Deducts package/component inventory EXACTLY ONCE for an order containing PACKAGE items.
 * Idempotent via InventoryLog / CustomerOrder.inventoryDeducted guard.
 */
export async function deductPackageInventoryForOrder(orderId: string, companyId: string) {
  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    include: { items: true },
  });
  if (!order) return { deducted: false, reason: "ORDER_NOT_FOUND" };

  const packageItems = order.items.filter(
    (item) => item.itemType === "PACKAGE" && item.storePackageId && item.packageSnapshot,
  );
  if (packageItems.length === 0) return { deducted: false, reason: "NO_PACKAGE_ITEMS" };

  // Idempotency guard: check if package stock deduction already logged for this order
  const alreadyLogged = await prisma.packageAuditLog.findFirst({
    where: {
      companyId,
      action: "INVENTORY_DEDUCTED",
      metadata: { equals: { orderId } } as any,
    },
  });
  if (alreadyLogged || order.inventoryDeducted) {
    return { deducted: false, alreadyDeducted: true };
  }

  await prisma.$transaction(async (tx) => {
    for (const item of packageItems) {
      const snapshot = item.packageSnapshot as unknown as PackagePurchaseSnapshot;
      const qty = Math.max(1, item.quantity || 1);
      const mode = snapshot.inventoryMode || "DEDUCT_COMPONENTS";

      if (mode === "DEDUCT_PACKAGE_STOCK" || mode === "HYBRID") {
        const pkg = await tx.storePackage.findUnique({
          where: { id: item.storePackageId! },
          select: { id: true, packageStock: true },
        });
        if (pkg && pkg.packageStock != null) {
          const nextStock = Math.max(0, pkg.packageStock - qty);
          await tx.storePackage.update({
            where: { id: pkg.id },
            data: { packageStock: nextStock },
          });
        }
      }

      if (mode === "DEDUCT_COMPONENTS" || mode === "HYBRID") {
        for (const comp of snapshot.components || []) {
          if (comp.componentType !== "PRODUCT") continue;
          const totalDeduct = Math.max(1, comp.quantity) * qty;

          if (comp.productId) {
            const prod = await tx.product.findFirst({
              where: { id: comp.productId, companyId },
              select: { id: true, quantity: true },
            });
            if (prod) {
              const prevQty = prod.quantity ?? 0;
              const nextQty = Math.max(0, prevQty - totalDeduct);
              await tx.product.update({
                where: { id: prod.id },
                data: { quantity: nextQty, isAvailable: nextQty > 0 },
              });
              await tx.inventoryItem.updateMany({
                where: { productId: prod.id, companyId },
                data: { quantity: nextQty },
              });
            }
          }

          if (comp.marketplaceListingId) {
            const listing = await tx.marketplaceListings.findFirst({
              where: { id: comp.marketplaceListingId, companyId },
              select: { id: true, quantity: true },
            });
            if (listing) {
              const nextQty = Math.max(0, (listing.quantity ?? 0) - totalDeduct);
              await tx.marketplaceListings.update({
                where: { id: listing.id },
                data: { quantity: nextQty, isAvailable: nextQty > 0 },
              });
            }
          }
        }
      }
    }

    await tx.customerOrder.update({
      where: { id: order.id },
      data: { inventoryDeducted: true },
    });

    await tx.packageAuditLog.create({
      data: {
        companyId,
        action: "INVENTORY_DEDUCTED",
        metadata: { orderId },
      },
    });
  });

  return { deducted: true };
}

/**
 * Restores package/component inventory idempotently when an order is cancelled.
 */
export async function restorePackageInventoryForOrder(orderId: string, companyId: string) {
  const deductedLog = await prisma.packageAuditLog.findFirst({
    where: {
      companyId,
      action: "INVENTORY_DEDUCTED",
      metadata: { equals: { orderId } } as any,
    },
  });
  if (!deductedLog) return { restored: false, reason: "NOT_DEDUCTED" };

  const alreadyRestored = await prisma.packageAuditLog.findFirst({
    where: {
      companyId,
      action: "INVENTORY_RESTORED",
      metadata: { equals: { orderId } } as any,
    },
  });
  if (alreadyRestored) return { restored: false, alreadyRestored: true };

  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    include: { items: true },
  });
  if (!order) return { restored: false };

  const packageItems = order.items.filter(
    (item) => item.itemType === "PACKAGE" && item.storePackageId && item.packageSnapshot,
  );

  await prisma.$transaction(async (tx) => {
    for (const item of packageItems) {
      const snapshot = item.packageSnapshot as unknown as PackagePurchaseSnapshot;
      const qty = Math.max(1, item.quantity || 1);
      const mode = snapshot.inventoryMode || "DEDUCT_COMPONENTS";

      if (mode === "DEDUCT_PACKAGE_STOCK" || mode === "HYBRID") {
        await tx.storePackage.updateMany({
          where: { id: item.storePackageId!, companyId },
          data: { packageStock: { increment: qty } },
        });
      }

      if (mode === "DEDUCT_COMPONENTS" || mode === "HYBRID") {
        for (const comp of snapshot.components || []) {
          if (comp.componentType !== "PRODUCT") continue;
          const totalRestore = Math.max(1, comp.quantity) * qty;
          if (comp.productId) {
            await tx.product.updateMany({
              where: { id: comp.productId, companyId },
              data: { quantity: { increment: totalRestore }, isAvailable: true },
            });
            await tx.inventoryItem.updateMany({
              where: { productId: comp.productId, companyId },
              data: { quantity: { increment: totalRestore } },
            });
          }
          if (comp.marketplaceListingId) {
            await tx.marketplaceListings.updateMany({
              where: { id: comp.marketplaceListingId, companyId },
              data: { quantity: { increment: totalRestore }, isAvailable: true },
            });
          }
        }
      }
    }

    await tx.packageAuditLog.create({
      data: {
        companyId,
        action: "INVENTORY_RESTORED",
        metadata: { orderId },
      },
    });
  });

  return { restored: true };
}

/**
 * Activates CustomerPackage & PackageEntitlement records STRICTLY on confirmed payment.
 * Idempotent per (orderId, orderItemId).
 */
export async function activateCustomerPackagesForOrder(orderId: string, companyId?: string) {
  const order = await prisma.customerOrder.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!order) return { activated: 0, packages: [] };

  const targetCompanyId = companyId || order.companyId;
  if (!targetCompanyId) return { activated: 0, packages: [] };
  const packageItems = order.items.filter(
    (item) => item.itemType === "PACKAGE" && item.storePackageId && item.packageSnapshot,
  );
  if (packageItems.length === 0) return { activated: 0, packages: [] };

  // Ensure component inventory is deducted once on confirmation if not already deducted
  await deductPackageInventoryForOrder(order.id, targetCompanyId);

  const createdPackages: any[] = [];
  const now = new Date();

  for (const item of packageItems) {
    const idempotencyKey = `pkg:${order.id}:${item.id}`;
    const existing = await prisma.customerPackage.findUnique({
      where: { idempotencyKey },
      include: { entitlements: true },
    });
    if (existing) {
      createdPackages.push(existing);
      continue;
    }

    const snapshot = item.packageSnapshot as unknown as PackagePurchaseSnapshot;
    const qty = Math.max(1, item.quantity || 1);
    const expiresAt = snapshot.validityDays
      ? new Date(now.getTime() + snapshot.validityDays * 24 * 60 * 60 * 1000)
      : null;
    const nextRenewalAt =
      snapshot.packageType === "SUBSCRIPTION"
        ? computeNextRenewalDate(now, snapshot.subscriptionInterval)
        : null;

    const created = await prisma.$transaction(async (tx) => {
      const cp = await tx.customerPackage.create({
        data: {
          companyId: targetCompanyId,
          storePackageId: item.storePackageId!,
          orderId: order.id,
          orderItemId: item.id,
          consumerId: order.consumerId ?? null,
          userId: order.operatorId ?? null,
          customerName: (order as any).name ?? (order as any).customerName ?? null,
          customerEmail: (order as any).email ?? (order as any).customerEmail ?? null,
          customerPhone: (order as any).phone ?? (order as any).customerPhone ?? null,
          packageType: snapshot.packageType as StorePackageType,
          packageName: snapshot.packageName,
          tierId: snapshot.tierId ?? null,
          tierName: snapshot.tierName ?? null,
          voucherCode: generateVoucherCode(),
          status: "ACTIVE",
          quantityPurchased: qty,
          totalPaid: item.totalPrice ?? item.price * qty,
          currency: snapshot.currency || "KES",
          packageSnapshot: snapshot as any,
          activatedAt: now,
          expiresAt,
          nextRenewalAt,
          idempotencyKey,
        },
      });

      const components = snapshot.components || [];
      if (components.length > 0) {
        for (const comp of components) {
          const totalUnits = Math.max(1, comp.quantity) * qty;
          await tx.packageEntitlement.create({
            data: {
              customerPackageId: cp.id,
              companyId: targetCompanyId,
              componentId: comp.componentId || null,
              componentType: (comp.componentType as PackageComponentType) || "SERVICE",
              targetId:
                comp.productId ||
                comp.marketplaceListingId ||
                comp.serviceId ||
                comp.digitalAssetId ||
                comp.courseId ||
                comp.tourPackageId ||
                comp.membershipPlanId ||
                null,
              title: comp.title,
              totalUnits,
              usedUnits: 0,
              remainingUnits: totalUnits,
              unitValue: comp.unitValue || 0,
              status: "ACTIVE",
              expiresAt,
            },
          });
        }
      } else {
        // Fallback single entitlement for packages with no itemized components
        await tx.packageEntitlement.create({
          data: {
            customerPackageId: cp.id,
            companyId: targetCompanyId,
            componentType: "SERVICE",
            title: snapshot.tierName ? `${snapshot.packageName} (${snapshot.tierName})` : snapshot.packageName,
            totalUnits: qty,
            usedUnits: 0,
            remainingUnits: qty,
            unitValue: snapshot.unitPrice,
            status: "ACTIVE",
            expiresAt,
          },
        });
      }

      for (const addon of snapshot.addons || []) {
        const totalUnits = Math.max(1, addon.quantity) * qty;
        await tx.packageEntitlement.create({
          data: {
            customerPackageId: cp.id,
            companyId: targetCompanyId,
            componentType: (addon.componentType as PackageComponentType) || "SERVICE",
            targetId: addon.productId || addon.marketplaceListingId || null,
            title: `Add-on: ${addon.title}`,
            totalUnits,
            usedUnits: 0,
            remainingUnits: totalUnits,
            unitValue: addon.unitPrice,
            status: "ACTIVE",
            expiresAt,
          },
        });
      }

      await tx.packageAuditLog.create({
        data: {
          companyId: targetCompanyId,
          storePackageId: item.storePackageId!,
          customerPackageId: cp.id,
          action: "ACTIVATED",
          afterState: {
            voucherCode: cp.voucherCode,
            status: cp.status,
            orderId: order.id,
            expiresAt,
          },
        },
      });

      const fullPackage = await tx.customerPackage.findUnique({
        where: { id: cp.id },
        include: { entitlements: true },
      });

      // If customer selected a booking date at checkout, auto-create confirmed ServiceBookings
      // linked to the matched services so they appear immediately in the store's booking calendar
      if (snapshot.bookingDate && fullPackage) {
        const parsedDate = new Date(snapshot.bookingDate);
        if (!isNaN(parsedDate.getTime())) {
          const serviceEntitlements = fullPackage.entitlements.filter(
            (e) => e.componentType === "SERVICE" || snapshot.packageType === "SERVICE_PACKAGE" || snapshot.packageType === "BOOKING_PACKAGE",
          );
          const primaryEnt = serviceEntitlements[0];
          if (primaryEnt) {
            const listingId =
              primaryEnt.targetId && /^[0-9a-fA-F]{24}$/.test(primaryEnt.targetId)
                ? primaryEnt.targetId
                : snapshot.marketplaceListingId || null;
            const day = parsedDate.toISOString().slice(0, 10);
            const startTime = String(snapshot.timeSlot || "10:00").split(/\s*-\s*/)[0].trim();
            await touchDayGuards(tx, targetCompanyId, [day]);
            const ctx = await loadDayContext({ companyId: targetCompanyId, serviceId: listingId, date: day }, tx);
            const minutes = ctx ? resolveDuration(ctx) : 60;
            const free = Boolean(
              ctx &&
                evaluateSlot(ctx, {
                  startMinute: timeStringToMinutes(startTime),
                  durationMinutes: minutes,
                  bufferMinutes: resolveBuffer(ctx),
                  enforceHours: true,
                }).available
            );
            await tx.serviceBooking.create({
              data: {
                companyId: targetCompanyId,
                marketplaceListingId:
                  primaryEnt.targetId && /^[0-9a-fA-F]{24}$/.test(primaryEnt.targetId)
                    ? primaryEnt.targetId
                    : snapshot.marketplaceListingId || null,
                orderId: order.id,
                customerPackageId: cp.id,
                consumerId: order.consumerId ?? null,
                customerName: cp.customerName || "Customer",
                customerPhone: cp.customerPhone || "N/A",
                customerEmail: cp.customerEmail || null,
                pricingModel: "PACKAGE",
                bookingReference: `BK-${randomInt(10_000_000, 100_000_000)}`,
                bookingDate: new Date(`${day}T00:00:00.000Z`),
                startTime,
                endTime: minutesToTimeString(timeStringToMinutes(startTime) + minutes),
                durationMinutes: minutes,
                basePrice: 0,
                totalAmount: 0,
                paymentStatus: "COMPLETED",
                // The package is already paid for, so a taken slot is settled by the business, not refused.
                status: free ? "CONFIRMED" : "PENDING_APPROVAL",
                channel: order.channel || "WEBSITE",
                notes: `Package ${cp.voucherCode} (${cp.packageName}): ${serviceEntitlements.map((e) => `${e.totalUnits}x ${e.title}`).join(", ")}`,
              },
            });
          }
        }
      }

      return fullPackage;
    });

    if (created) {
      createdPackages.push(created);
      // Fire-and-forget activation notification with voucher code & expiry
      import("@/lib/notifications/notificationService")
        .then(({ NotificationService }) =>
          NotificationService.publishEvent({
            companyId: targetCompanyId,
            eventType: "ORDER_FULFILLED",
            severity: "INFO",
            resourceType: "order",
            resourceId: order.id,
            title: `Package Activated: ${created.packageName}`,
            message: `Your package "${created.packageName}" is now active! Voucher: ${created.voucherCode}${created.expiresAt ? ` (Valid until ${new Date(created.expiresAt).toLocaleDateString()})` : ""}. Included: ${(created.entitlements || []).map((e: any) => `${e.totalUnits}x ${e.title}`).join(", ")}.`,
            recipientPolicy: created.userId
              ? { type: "SPECIFIC_USERS", userIds: [created.userId] }
              : { type: "STORE_ADMINS" },
            channels: ["IN_APP", "EMAIL", "WHATSAPP"],
            idempotencyKey: `pkg_activated_${created.id}`,
            metadata: {
              customerPackageId: created.id,
              voucherCode: created.voucherCode,
              orderId: order.id,
            },
          }),
        )
        .catch(() => {});
    }
  }

  return { activated: createdPackages.length, packages: createdPackages };
}

/**
 * Transaction-safe, idempotent redemption of an individual PackageEntitlement.
 */
export async function redeemPackageEntitlement(params: {
  companyId: string;
  customerPackageId: string;
  entitlementId: string;
  unitsUsed?: number;
  actorUserId?: string;
  staffId?: string;
  serviceBookingId?: string;
  bookingId?: string;
  deliveryId?: string;
  notes?: string;
  idempotencyKey?: string;
}) {
  const unitsUsed = Math.max(1, Math.floor(Number(params.unitsUsed) || 1));
  const idempotencyKey =
    params.idempotencyKey ||
    `redeem:${params.customerPackageId}:${params.entitlementId}:${Date.now()}:${crypto.randomBytes(3).toString("hex")}`;

  const existingRedemption = await prisma.packageRedemption.findUnique({
    where: { idempotencyKey },
  });
  if (existingRedemption) {
    return { alreadyRedeemed: true, redemption: existingRedemption };
  }

  return prisma.$transaction(async (tx) => {
    const cp = await tx.customerPackage.findFirst({
      where: { id: params.customerPackageId, companyId: params.companyId },
      include: { entitlements: true },
    });
    if (!cp) throw new Error("Purchased package not found.");

    if (!["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status)) {
      throw new Error(`Cannot redeem package in status "${cp.status}".`);
    }

    if (cp.expiresAt && new Date() > new Date(cp.expiresAt)) {
      await tx.customerPackage.update({
        where: { id: cp.id },
        data: { status: "EXPIRED" },
      });
      await tx.packageEntitlement.updateMany({
        where: { customerPackageId: cp.id, status: "ACTIVE" },
        data: { status: "EXPIRED" },
      });
      throw new Error("This package has expired and can no longer be redeemed.");
    }

    const entitlement = cp.entitlements.find((e) => e.id === params.entitlementId);
    if (!entitlement) throw new Error("Package entitlement not found.");
    if (entitlement.status !== "ACTIVE") {
      throw new Error(`Entitlement "${entitlement.title}" is ${entitlement.status}.`);
    }
    if (entitlement.remainingUnits < unitsUsed) {
      throw new Error(
        `Insufficient remaining units for "${entitlement.title}" (Remaining: ${entitlement.remainingUnits}, Requested: ${unitsUsed}).`,
      );
    }

    const nextUsed = entitlement.usedUnits + unitsUsed;
    const nextRemaining = entitlement.remainingUnits - unitsUsed;
    const nextEntStatus = nextRemaining === 0 ? "EXHAUSTED" : "ACTIVE";

    const updatedEntitlement = await tx.packageEntitlement.update({
      where: { id: entitlement.id },
      data: {
        usedUnits: nextUsed,
        remainingUnits: nextRemaining,
        status: nextEntStatus,
      },
    });

    const redemption = await tx.packageRedemption.create({
      data: {
        companyId: params.companyId,
        customerPackageId: cp.id,
        entitlementId: entitlement.id,
        redeemedByStaffId: params.staffId ?? null,
        redeemedByUserId: params.actorUserId ?? null,
        unitsUsed,
        serviceBookingId: params.serviceBookingId ?? null,
        bookingId: params.bookingId ?? null,
        deliveryId: params.deliveryId ?? null,
        notes: params.notes ?? null,
        status: "COMPLETED",
        idempotencyKey,
      },
    });

    // Check if all entitlements are exhausted
    const allExhausted = cp.entitlements.every((e) =>
      e.id === entitlement.id ? nextRemaining === 0 : e.remainingUnits === 0,
    );
    const nextPkgStatus = allExhausted ? "COMPLETED" : "PARTIALLY_REDEEMED";

    await tx.customerPackage.update({
      where: { id: cp.id },
      data: { status: nextPkgStatus },
    });

    await tx.packageAuditLog.create({
      data: {
        companyId: params.companyId,
        storePackageId: cp.storePackageId,
        customerPackageId: cp.id,
        actorUserId: params.actorUserId ?? null,
        action: "REDEEMED",
        beforeState: { entitlementId: entitlement.id, remainingUnits: entitlement.remainingUnits, status: cp.status },
        afterState: { entitlementId: entitlement.id, remainingUnits: nextRemaining, status: nextPkgStatus },
        metadata: { unitsUsed, redemptionId: redemption.id, serviceBookingId: params.serviceBookingId },
      },
    });

    return {
      alreadyRedeemed: false,
      redemption,
      entitlement: updatedEntitlement,
      packageStatus: nextPkgStatus,
    };
  });
}

/**
 * Revokes / refunds CustomerPackages linked to an order on refund or cancellation.
 * Computes proportional refundable value for partially consumed prepaid packages.
 */
export async function revokeCustomerPackagesForOrder(
  orderId: string,
  options: { reason?: string; actorUserId?: string; isRefund?: boolean } = {},
) {
  const packages = await prisma.customerPackage.findMany({
    where: { orderId },
    include: { entitlements: true },
  });
  if (packages.length === 0) return { revoked: 0, proportionalRefundTotal: 0 };

  const targetStatus = options.isRefund ? "REFUNDED" : "CANCELLED";
  let proportionalRefundTotal = 0;

  for (const cp of packages) {
    if (cp.status === "REFUNDED" || cp.status === "CANCELLED") continue;

    // Proportional unused value calculation for partially redeemed prepaid packages
    const totalValue = cp.entitlements.reduce((sum, e) => sum + e.totalUnits * e.unitValue, 0);
    const unusedValue = cp.entitlements.reduce((sum, e) => sum + e.remainingUnits * e.unitValue, 0);
    const refundAmount =
      totalValue > 0
        ? Number(((unusedValue / totalValue) * cp.totalPaid).toFixed(2))
        : cp.entitlements.every((e) => e.usedUnits === 0)
          ? cp.totalPaid
          : 0;

    proportionalRefundTotal += refundAmount;

    await prisma.$transaction(async (tx) => {
      await tx.customerPackage.update({
        where: { id: cp.id },
        data: {
          status: targetStatus,
          cancellationReason: options.reason || (options.isRefund ? "Order refunded" : "Order cancelled"),
          ...(options.isRefund
            ? { refundedAt: new Date(), refundedAmount: refundAmount }
            : { cancelledAt: new Date() }),
        },
      });

      await tx.packageEntitlement.updateMany({
        where: { customerPackageId: cp.id, status: "ACTIVE" },
        data: { status: options.isRefund ? "REFUNDED" : "REVOKED", remainingUnits: 0 },
      });

      await tx.packageAuditLog.create({
        data: {
          companyId: cp.companyId,
          storePackageId: cp.storePackageId,
          customerPackageId: cp.id,
          actorUserId: options.actorUserId ?? null,
          action: options.isRefund ? "REFUNDED" : "CANCELLED",
          beforeState: { status: cp.status },
          afterState: { status: targetStatus, refundedAmount: refundAmount },
          metadata: { orderId, reason: options.reason },
        },
      });
    });
  }

  return { revoked: packages.length, proportionalRefundTotal: Number(proportionalRefundTotal.toFixed(2)) };
}

/** Gives the visit back when a booking made from a package is cancelled before it happened. Safe to repeat. */
export async function returnPackageVisit(tx: any, companyId: string, serviceBookingId: string, actorUserId?: string | null) {
  const used = await tx.packageRedemption.findFirst({
    where: { companyId, serviceBookingId, status: "COMPLETED" },
    include: { customerPackage: true, entitlement: true },
  });
  if (!used || ["REFUNDED", "CANCELLED"].includes(used.customerPackage.status)) return;
  await tx.packageRedemption.update({ where: { id: used.id }, data: { status: "REVERSED" } });
  const expired = used.customerPackage.expiresAt && used.customerPackage.expiresAt < new Date();
  await tx.packageEntitlement.update({
    where: { id: used.entitlementId },
    data: {
      usedUnits: Math.max(0, used.entitlement.usedUnits - used.unitsUsed),
      remainingUnits: used.entitlement.remainingUnits + used.unitsUsed,
      ...(used.entitlement.status === "EXHAUSTED" ? { status: expired ? "EXPIRED" : "ACTIVE" } : {}),
    },
  });
  if (used.customerPackage.status === "COMPLETED") {
    await tx.customerPackage.update({ where: { id: used.customerPackageId }, data: { status: expired ? "EXPIRED" : "PARTIALLY_REDEEMED" } });
  }
  await tx.packageAuditLog.create({
    data: {
      companyId,
      storePackageId: used.customerPackage.storePackageId,
      customerPackageId: used.customerPackageId,
      actorUserId: actorUserId && /^[0-9a-fA-F]{24}$/.test(actorUserId) ? actorUserId : null,
      action: "REVERSED",
      metadata: { redemptionId: used.id, serviceBookingId, unitsReturned: used.unitsUsed },
    },
  });
}
