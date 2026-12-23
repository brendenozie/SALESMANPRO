import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";

export const GET = withApiHandler(
  async (_request: Request, { companyId, user, permissions }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(user, "REPORTS_EXPORT", permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const [
      donationsSummary,
      pledgesSummary,
      expensesSummary,
      grantsSummary,
      membersByStatus,
      volunteersAgg,
      beneficiariesCount,
      assistancesCount,
      indicators,
    ] = await Promise.all([
      prisma.donation.aggregate({
        _sum: { amount: true },
        _count: { id: true },
        where: { companyId, status: "SUCCESS" },
      }),
      prisma.donation.aggregate({
        _sum: { amount: true },
        _count: { id: true },
        where: { companyId, status: "PENDING", donationType: "PLEDGE" },
      }),
      prisma.expense.aggregate({
        _sum: { amount: true },
        _count: { id: true },
        where: { companyId, status: { in: ["Paid", "Approved"] } },
      }),
      prisma.grant.aggregate({
        _sum: { amountAwarded: true },
        _count: { id: true },
        where: { companyId, status: { in: ["AWARDED", "ACTIVE", "REPORTING", "CLOSED"] } },
      }),
      prisma.nonprofitMember.groupBy({
        by: ["status"],
        where: { companyId },
        _count: { id: true },
      }),
      prisma.volunteerProfile.aggregate({
        _sum: { totalHours: true },
        _count: { id: true },
        where: { companyId, status: "APPROVED" },
      }),
      prisma.beneficiary.count({ where: { companyId } }),
      prisma.assistanceRecord.count({ where: { companyId } }),
      prisma.impactIndicator.findMany({ where: { companyId, isVerified: true }, take: 200 }),
    ]);

    return formatResponse(true, {
      financial: {
        confirmedDonationsTotal: donationsSummary._sum.amount || 0,
        confirmedDonationsCount: donationsSummary._count.id,
        outstandingPledgesTotal: pledgesSummary._sum.amount || 0,
        outstandingPledgesCount: pledgesSummary._count.id,
        approvedExpensesTotal: expensesSummary._sum.amount || 0,
        approvedExpensesCount: expensesSummary._count.id,
        grantsAwardedTotal: grantsSummary._sum.amountAwarded || 0,
        grantsAwardedCount: grantsSummary._count.id,
      },
      community: {
        membersByStatus,
        approvedVolunteersCount: volunteersAgg._count.id,
        totalVolunteerHours: volunteersAgg._sum.totalHours || 0,
      },
      impact: {
        totalBeneficiariesServed: beneficiariesCount,
        totalAssistancesDelivered: assistancesCount,
        verifiedIndicators: indicators,
      },
    }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "reports.finance", "reports.sales"] }
);
