import prisma from "@/server/db/prismadb";

export interface RenewalRunOptions {
  dryRun?: boolean;
  companyId?: string;
  limit?: number;
}

export interface RenewalRunSummary {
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
  const now = new Date();
  const limit = Math.min(Math.max(1, options.limit ?? 100), 500);
  const summary: RenewalRunSummary = {
    expiredPackages: 0,
    expiryRemindersSent: 0,
    dueSubscriptions: 0,
    renewalsProcessed: 0,
    skippedAlreadyProcessed: 0,
    errors: [],
  };

  // 1. Expire elapsed packages
  const expiredCandidates = await prisma.customerPackage.findMany({
    where: {
      ...(options.companyId ? { companyId: options.companyId } : {}),
      status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
      expiresAt: { lte: now },
    },
    select: { id: true, companyId: true, storePackageId: true, status: true },
    take: limit,
  });

  if (!options.dryRun) {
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
  } else {
    summary.expiredPackages = expiredCandidates.length;
  }

  // 2. Process due recurring SUBSCRIPTION packages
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
    take: limit,
  });

  summary.dueSubscriptions = dueSubs.length;

  for (const cp of dueSubs) {
    try {
      const cycleKey = cp.nextRenewalAt ? cp.nextRenewalAt.toISOString().slice(0, 10) : now.toISOString().slice(0, 10);
      const idempotencyKey = `pkg-renewal:${cp.id}:${cycleKey}`;

      const existingAudit = await prisma.packageAuditLog.findFirst({
        where: {
          companyId: cp.companyId,
          customerPackageId: cp.id,
          action: "SUBSCRIPTION_RENEWAL_QUEUED",
          metadata: { equals: { idempotencyKey } } as any,
        },
      });
      if (existingAudit) {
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

      await prisma.$transaction(async (tx) => {
        const renewalOrder = await tx.customerOrder.create({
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
            orderType: "PACKAGE",
            source: "WEBSITE",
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
              renewalOrderId: renewalOrder.id,
              renewalAmount: renewalPrice,
              nextRenewalAt: nextCycleDate.toISOString(),
            },
          },
        });
      });

      summary.renewalsProcessed++;
    } catch (err: any) {
      summary.errors.push({ customerPackageId: cp.id, error: err?.message || String(err) });
    }
  }

  // 3. Send 7-day expiry reminders for active packages with unused sessions/credits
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
    take: limit,
  });

  for (const cp of expiringSoon) {
    if (!cp.entitlements || cp.entitlements.length === 0) continue;
    const alreadyReminded = await prisma.packageAuditLog.findFirst({
      where: {
        companyId: cp.companyId,
        customerPackageId: cp.id,
        action: "EXPIRY_REMINDER_SENT",
      },
    });
    if (alreadyReminded) continue;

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

  return summary;
}
