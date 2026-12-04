import prisma from "@/server/db/prismadb";

export interface RenewalRunOptions {
  dryRun?: boolean;
  companyId?: string;
  limit?: number;
}

export interface RenewalRunSummary {
  ranAt: string;
  durationMs: number;
  expiredPackages: number;
  expiryRemindersSent: number;
  dueSubscriptions: number;
  renewalsProcessed: number;
  skippedAlreadyProcessed: number;
  errors: Array<{ customerPackageId: string; error: string }>;
}

function advanceRenewalDate(from: Date, interval?: string | null): Date {
  const next = new Date(from);
  switch ((interval || "MONTHLY").toUpperCase()) {
    case "DAILY":
      next.setDate(next.getDate() + 1);
      return next;
    case "WEEKLY":
      next.setDate(next.getDate() + 7);
      return next;
    case "QUARTERLY":
      next.setMonth(next.getMonth() + 3);
      return next;
    case "YEARLY":
      next.setFullYear(next.getFullYear() + 1);
      return next;
    case "MONTHLY":
    default:
      next.setMonth(next.getMonth() + 1);
      return next;
  }
}

/**
 * Scheduled worker that:
 * 1. Expires past-due CustomerPackages & active PackageEntitlements.
 * 2. Processes due SUBSCRIPTION packages (nextRenewalAt <= now) idempotently,
 *    creating a pending renewal CustomerOrder and advancing nextRenewalAt.
 */
export async function processDuePackageRenewals(
  options: RenewalRunOptions = {},
): Promise<RenewalRunSummary> {
  const startedAt = Date.now();
  const now = new Date();
  const batchSize = Math.min(Math.max(1, options.limit ?? 100), 500);
  const maxRecordsPerPhase = options.limit ? batchSize : 2000;
  const summary: RenewalRunSummary = {
    ranAt: now.toISOString(),
    durationMs: 0,
    expiredPackages: 0,
    expiryRemindersSent: 0,
    dueSubscriptions: 0,
    renewalsProcessed: 0,
    skippedAlreadyProcessed: 0,
    errors: [],
  };

  // 1. Expire elapsed packages (batched)
  if (options.dryRun) {
    summary.expiredPackages = await prisma.customerPackage.count({
      where: {
        ...(options.companyId ? { companyId: options.companyId } : {}),
        status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
        expiresAt: { lte: now },
      },
    });
  } else {
    let processedExpired = 0;
    while (processedExpired < maxRecordsPerPhase) {
      const expiredCandidates = await prisma.customerPackage.findMany({
        where: {
          ...(options.companyId ? { companyId: options.companyId } : {}),
          status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
          expiresAt: { lte: now },
        },
        select: { id: true, companyId: true, storePackageId: true, status: true },
        take: Math.min(batchSize, maxRecordsPerPhase - processedExpired),
      });
      if (expiredCandidates.length === 0) break;

      for (const cp of expiredCandidates) {
        try {
          await prisma.$transaction(async (tx) => {
            await tx.customerPackage.update({
              where: { id: cp.id },
              data: { status: "EXPIRED" },
            });
            await tx.packageEntitlement.updateMany({
              where: { customerPackageId: cp.id, status: "ACTIVE" },
              data: { status: "EXPIRED" },
            });
            await tx.packageAuditLog.create({
              data: {
                companyId: cp.companyId,
                storePackageId: cp.storePackageId,
                customerPackageId: cp.id,
                action: "EXPIRED",
                beforeState: { status: cp.status },
                afterState: { status: "EXPIRED" },
              },
            });
          });
          summary.expiredPackages++;
        } catch (err: any) {
          summary.errors.push({ customerPackageId: cp.id, error: err?.message || String(err) });
        }
      }
      processedExpired += expiredCandidates.length;
      if (expiredCandidates.length < batchSize) break;
    }
  }

  // 2. Process due recurring SUBSCRIPTION packages (prefetch audit logs to avoid N+1)
  const dueSubs = await prisma.customerPackage.findMany({
    where: {
      ...(options.companyId ? { companyId: options.companyId } : {}),
      packageType: "SUBSCRIPTION",
      status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
      nextRenewalAt: { lte: now },
    },
    include: {
      storePackage: {
        select: {
          id: true,
          name: true,
          basePrice: true,
          currency: true,
          subscriptionInterval: true,
          marketplaceListingId: true,
          isPublished: true,
          status: true,
        },
      },
    },
    take: maxRecordsPerPhase,
  });

  summary.dueSubscriptions = dueSubs.length;

  const dueSubIds = dueSubs.map((d) => d.id);
  const existingRenewalLogs = dueSubIds.length > 0
    ? await prisma.packageAuditLog.findMany({
        where: {
          customerPackageId: { in: dueSubIds },
          action: "SUBSCRIPTION_RENEWAL_QUEUED",
        },
        select: { customerPackageId: true, metadata: true },
      })
    : [];

  const processedRenewalKeys = new Set<string>();
  for (const log of existingRenewalLogs) {
    const key = (log.metadata as any)?.idempotencyKey;
    if (log.customerPackageId && typeof key === "string") {
      processedRenewalKeys.add(`${log.customerPackageId}:${key}`);
    }
  }

  for (const cp of dueSubs) {
    try {
      const cycleKey = cp.nextRenewalAt ? cp.nextRenewalAt.toISOString().slice(0, 10) : now.toISOString().slice(0, 10);
      const idempotencyKey = `pkg-renewal:${cp.id}:${cycleKey}`;

      if (processedRenewalKeys.has(`${cp.id}:${idempotencyKey}`)) {
        summary.skippedAlreadyProcessed++;
        continue;
      }

      if (options.dryRun) {
        summary.renewalsProcessed++;
        continue;
      }

      const interval =
        cp.storePackage?.subscriptionInterval ||
        (cp.packageSnapshot as any)?.subscriptionInterval ||
        "MONTHLY";
      const nextCycleDate = advanceRenewalDate(cp.nextRenewalAt || now, interval);
      const renewalPrice = cp.totalPaid > 0 ? cp.totalPaid : (cp.storePackage?.basePrice ?? 0);
      const currency = cp.storePackage?.currency || "KES";

      const renewalOrder = await prisma.$transaction(async (tx) => {
        const createdOrder = await tx.customerOrder.create({
          data: {
            companyId: cp.companyId,
            consumerId: cp.consumerId ?? undefined,
            name: cp.customerName || "Subscription Customer",
            email: cp.customerEmail || "subscription@salesmanpro.local",
            phone: cp.customerPhone || "N/A",
            totalPrice: renewalPrice,
            totalFinalPrice: renewalPrice,
            status: "PENDING",
            paymentStatus: "PENDING",
            channel: "WEBSITE",
            notes: `Auto-renewal invoice for ${cp.packageName} (${cp.voucherCode}) — cycle ${cycleKey}`,
            items: {
              create: [
                {
                  marketplaceListingId: cp.storePackage?.marketplaceListingId || undefined,
                  itemType: "PACKAGE",
                  storePackageId: cp.storePackageId,
                  quantity: cp.quantityPurchased || 1,
                  price: renewalPrice,
                  totalPrice: renewalPrice,
                  packageSnapshot: cp.packageSnapshot as any,
                },
              ],
            },
          },
        });

        await tx.customerPackage.update({
          where: { id: cp.id },
          data: {
            nextRenewalAt: nextCycleDate,
          },
        });

        await tx.packageAuditLog.create({
          data: {
            companyId: cp.companyId,
            storePackageId: cp.storePackageId,
            customerPackageId: cp.id,
            action: "SUBSCRIPTION_RENEWAL_QUEUED",
            metadata: {
              idempotencyKey,
              renewalOrderId: createdOrder.id,
              renewalAmount: renewalPrice,
              nextRenewalAt: nextCycleDate.toISOString(),
            },
          },
        });

        return createdOrder;
      });

      // Notify customer that their subscription renewal invoice is ready
      try {
        const { NotificationService } = await import("@/lib/notifications/notificationService");
        await (NotificationService as any)
          .send({
            companyId: cp.companyId,
            recipientId: cp.userId || cp.consumerId || undefined,
            recipientEmail: cp.customerEmail || undefined,
            recipientPhone: cp.customerPhone || undefined,
            type: "GENERAL",
            title: `Renewal Ready: "${cp.packageName}"`,
            message: `Your ${interval.toLowerCase()} renewal invoice for ${cp.packageName} (${cp.voucherCode}) is ready for ${currency} ${renewalPrice.toLocaleString()}. Complete payment to keep your benefits uninterrupted.`,
            channels: ["IN_APP", "EMAIL", "WHATSAPP"],
            metadata: {
              customerPackageId: cp.id,
              voucherCode: cp.voucherCode,
              renewalOrderId: renewalOrder.id,
              renewalAmount: renewalPrice,
              nextRenewalAt: nextCycleDate.toISOString(),
            },
          })
          .catch(() => {});
      } catch {
        // Notification delivery failure should not roll back a queued renewal
      }

      summary.renewalsProcessed++;
    } catch (err: any) {
      summary.errors.push({ customerPackageId: cp.id, error: err?.message || String(err) });
    }
  }

  // 3. Send 7-day expiry reminders for active packages with unused sessions/credits (prefetch audit logs)
  const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const expiringSoon = await prisma.customerPackage.findMany({
    where: {
      ...(options.companyId ? { companyId: options.companyId } : {}),
      status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
      expiresAt: { gt: now, lte: sevenDaysAhead },
    },
    include: {
      entitlements: { where: { status: "ACTIVE", remainingUnits: { gt: 0 } } },
    },
    take: maxRecordsPerPhase,
  });

  const expiringIds = expiringSoon.map((c) => c.id);
  const existingReminderLogs = expiringIds.length > 0
    ? await prisma.packageAuditLog.findMany({
        where: {
          customerPackageId: { in: expiringIds },
          action: "EXPIRY_REMINDER_SENT",
        },
        select: { customerPackageId: true },
      })
    : [];
  const remindedPackageIds = new Set(
    existingReminderLogs.map((l) => l.customerPackageId).filter(Boolean) as string[],
  );

  for (const cp of expiringSoon) {
    if (!cp.entitlements || cp.entitlements.length === 0) continue;
    if (remindedPackageIds.has(cp.id)) continue;

    if (!options.dryRun) {
      try {
        const { NotificationService } = await import("@/lib/notifications/notificationService");
        const remainingSummary = cp.entitlements
          .map((e) => `${e.remainingUnits}x ${e.title}`)
          .join(", ");
        await (NotificationService as any)
          .send({
            companyId: cp.companyId,
            recipientId: cp.userId || cp.consumerId || undefined,
            recipientEmail: cp.customerEmail || undefined,
            recipientPhone: cp.customerPhone || undefined,
            type: "GENERAL",
            title: `Reminder: "${cp.packageName}" expires soon`,
            message: `Your package ${cp.voucherCode} expires on ${cp.expiresAt ? new Date(cp.expiresAt).toLocaleDateString() : "soon"}. Unused balance: ${remainingSummary}. Book or redeem before expiry!`,
            channels: ["IN_APP", "EMAIL", "WHATSAPP"],
            metadata: { customerPackageId: cp.id, voucherCode: cp.voucherCode },
          })
          .catch(() => {});

        await prisma.packageAuditLog.create({
          data: {
            companyId: cp.companyId,
            storePackageId: cp.storePackageId,
            customerPackageId: cp.id,
            action: "EXPIRY_REMINDER_SENT",
            metadata: { expiresAt: cp.expiresAt?.toISOString(), remainingSummary },
          },
        });
      } catch (err: any) {
        summary.errors.push({ customerPackageId: cp.id, error: err?.message || String(err) });
        continue;
      }
    }
    summary.expiryRemindersSent++;
  }

  summary.durationMs = Date.now() - startedAt;
  return summary;
}
