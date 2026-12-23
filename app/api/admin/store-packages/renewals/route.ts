import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { processDuePackageRenewals } from "@/lib/packages/packageRenewalWorker";

async function handleGet(_request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const now = new Date();
  const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    dueSubscriptionsCount,
    upcomingRenewals7dCount,
    expiringSoon7dCount,
    expiredNeedingSweepCount,
    pendingRenewalOrdersCount,
    recentLogs,
  ] = await Promise.all([
    prisma.customerPackage.count({
      where: {
        companyId,
        packageType: "SUBSCRIPTION",
        status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
        nextRenewalAt: { lte: now },
      },
    }),
    prisma.customerPackage.count({
      where: {
        companyId,
        packageType: "SUBSCRIPTION",
        status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
        nextRenewalAt: { gt: now, lte: sevenDaysAhead },
      },
    }),
    prisma.customerPackage.count({
      where: {
        companyId,
        status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
        expiresAt: { gt: now, lte: sevenDaysAhead },
      },
    }),
    prisma.customerPackage.count({
      where: {
        companyId,
        status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
        expiresAt: { lte: now },
      },
    }),
    prisma.customerOrder.count({
      where: {
        companyId,
        paymentStatus: "PENDING",
        notes: { startsWith: "Auto-renewal invoice" },
      },
    }),
    prisma.packageAuditLog.findMany({
      where: {
        companyId,
        action: { in: ["SUBSCRIPTION_RENEWAL_QUEUED", "EXPIRY_REMINDER_SENT", "EXPIRED"] },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        customerPackageId: true,
        createdAt: true,
        metadata: true,
      },
    }),
  ]);

  return formatResponse(true, {
    dueSubscriptionsCount,
    upcomingRenewals7dCount,
    expiringSoon7dCount,
    expiredNeedingSweepCount,
    pendingRenewalOrdersCount,
    recentLogs,
  });
}

async function handlePost(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const body = await request.json().catch(() => ({}));
  const dryRun = Boolean(body?.dryRun);

  const summary = await processDuePackageRenewals({
    companyId,
    dryRun,
  });

  return formatResponse(
    true,
    summary,
    dryRun ? "Dry-run preview completed." : "Package renewals & expiry sweep completed.",
  );
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.view"], companyRecords: { customerPackageId: "customerPackage" },
});

export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.edit"], companyRecords: { customerPackageId: "customerPackage" },
});
