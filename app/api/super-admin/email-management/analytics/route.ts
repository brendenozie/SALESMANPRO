import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const search = req.nextUrl.searchParams.get("search")?.trim() || "";
    const limit = Math.min(100, Math.max(10, Number(req.nextUrl.searchParams.get("limit") || 30)));

    const [
      accountTotals,
      revenueAgg,
      bouncedCount,
      failedLogCount,
      recentPurchases,
      topAccounts,
      accounts,
    ] = await Promise.all([
      prisma.emailUsageAccount.aggregate({
        _sum: {
          totalEmailsSent: true,
          totalFreeSent: true,
          totalPaidSent: true,
          totalProtectedSent: true,
          totalFailed: true,
          paidCreditsBalance: true,
          freeAllowanceTotal: true,
          freeAllowanceUsed: true,
        },
        _count: { id: true },
      }),
      prisma.emailCreditTransaction.aggregate({
        where: { type: "PURCHASE", status: "COMPLETED" },
        _sum: { amountPaid: true, creditsDelta: true },
        _count: { id: true },
      }),
      prisma.emailDeliveryLog.count({ where: { status: "BOUNCED" } }),
      prisma.emailDeliveryLog.count({ where: { status: "FAILED" } }),
      prisma.emailCreditTransaction.findMany({
        where: { type: "PURCHASE" },
        include: {
          company: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.emailUsageAccount.findMany({
        include: {
          company: { select: { id: true, name: true, slug: true, contactEmail: true } },
        },
        orderBy: { totalEmailsSent: "desc" },
        take: 10,
      }),
      prisma.emailUsageAccount.findMany({
        where: search
          ? {
              company: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { slug: { contains: search, mode: "insensitive" } },
                ],
              },
            }
          : undefined,
        include: {
          company: { select: { id: true, name: true, slug: true, contactEmail: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: limit,
      }),
    ]);

    const sum = accountTotals._sum;
    const totalFreeRemaining = Math.max(
      0,
      (sum.freeAllowanceTotal || 0) - (sum.freeAllowanceUsed || 0)
    );

    return formatResponse(
      true,
      {
        summary: {
          totalAccounts: accountTotals._count.id,
          totalEmailsSent: sum.totalEmailsSent || 0,
          totalFreeSent: sum.totalFreeSent || 0,
          totalPaidSent: sum.totalPaidSent || 0,
          totalProtectedSent: sum.totalProtectedSent || 0,
          totalFailed: sum.totalFailed || 0,
          bouncedEmails: bouncedCount,
          failedDeliveryLogs: failedLogCount,
          totalPaidCreditsRemaining: sum.paidCreditsBalance || 0,
          totalFreeCreditsRemaining: totalFreeRemaining,
          totalRevenue: revenueAgg._sum.amountPaid || 0,
          totalCreditsPurchased: revenueAgg._sum.creditsDelta || 0,
          completedPurchases: revenueAgg._count.id,
        },
        topConsumers: topAccounts,
        recentPurchases,
        accounts,
      },
      "Super Admin email monetization analytics retrieved"
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);
