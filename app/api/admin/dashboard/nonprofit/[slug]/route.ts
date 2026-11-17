import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const GET = withApiHandler(
  async (_request, { params, user, companyId: resolvedTenantId }) => {
    const rawCompanyIdentifier = params?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier);
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: {
        id: true,
        currency: true,
        nonprofitOrgProfile: { select: { organizationType: true, enabledModules: true } },
      },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const companyId = companyRecord.id;
    const userId = user?.id;

    if (!userId || !companyId || (resolvedTenantId && resolvedTenantId !== companyId)) {
      return formatResponse(false, { message: "Unauthorized or Company mismatch" }, "Forbidden", 403);
    }

    const cacheKey = buildTenantCacheKey(companyId, "nonprofit", { dashboard: "v2" });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch { }

    try {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const quarterStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
      const weekEnd = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000);
      const ytdStart = new Date(now.getFullYear(), 0, 1);
      const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

      const donationWhere = {
        status: "SUCCESS" as const,
        OR: [{ companyId }, { project: { companyId } }, { donor: { companyId } }],
      };

      const [
        donationAggregate,
        activeCampaigns,
        approvedVolunteers,
        activeMembers,
        pendingMembers,
        upcomingEvents,
        openBeneficiaries,
        activeGroups,
        tasks,
        recentDonations,
        recentVolunteers,
      ] = await Promise.all([
        prisma.donation.aggregate({
          _sum: { amount: true },
          where: { ...donationWhere, donationDate: { gte: ytdStart } },
        }),
        prisma.campaign.count({ where: { companyId, status: "ACTIVE" } }),
        prisma.volunteerProfile.count({ where: { companyId, status: "APPROVED" } }),
        prisma.nonprofitMember.count({ where: { companyId, status: "ACTIVE" } }),
        prisma.nonprofitMember.count({ where: { companyId, status: "PENDING" } }),
        prisma.event.count({
          where: { companyId, eventStatus: "SCHEDULED", startDateTime: { gte: quarterStart } },
        }),
        prisma.beneficiary.count({ where: { companyId, caseStatus: { in: ["OPEN", "IN_PROGRESS"] } } }),
        prisma.communityGroup.count({ where: { companyId, status: "ACTIVE" } }),
        prisma.task.findMany({
          where: {
            assignedToId: userId,
            companyId,
            status: { in: ["PENDING", "IN_PROGRESS"] },
            dueDate: { gte: todayStart, lte: weekEnd },
          },
          take: 5,
          orderBy: { dueDate: "asc" },
          select: { id: true, taskName: true, dueDate: true, dueTime: true },
        }),
        prisma.donation.findMany({
          where: { ...donationWhere, donationDate: { gte: sixMonthsAgo } },
          select: { amount: true, donationDate: true },
        }),
        prisma.volunteerProfile.findMany({
          where: { companyId, createdAt: { gte: sixMonthsAgo } },
          select: { createdAt: true },
        }),
      ]);

      // Build real 6-month series from persisted records
      const monthBuckets: { key: string; month: string; amount: number; newVolunteers: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        monthBuckets.push({
          key: `${d.getFullYear()}-${d.getMonth()}`,
          month: MONTH_NAMES[d.getMonth()],
          amount: 0,
          newVolunteers: 0,
        });
      }

      for (const don of recentDonations) {
        const dt = new Date(don.donationDate);
        const bucket = monthBuckets.find((b) => b.key === `${dt.getFullYear()}-${dt.getMonth()}`);
        if (bucket) bucket.amount += don.amount;
      }

      for (const vol of recentVolunteers) {
        const dt = new Date(vol.createdAt);
        const bucket = monthBuckets.find((b) => b.key === `${dt.getFullYear()}-${dt.getMonth()}`);
        if (bucket) bucket.newVolunteers += 1;
      }

      const responseData = {
        currency: companyRecord.currency || "KES",
        organizationType: companyRecord.nonprofitOrgProfile?.organizationType || "NGO",
        enabledModules: companyRecord.nonprofitOrgProfile?.enabledModules || null,
        metrics: {
          totalDonations: donationAggregate._sum.amount || 0,
          activeCampaigns,
          totalVolunteers: approvedVolunteers,
          activeMembers,
          pendingMembers,
          upcomingEvents,
          openBeneficiaries,
          activeGroups,
        },
        tasks: tasks.map((task) => ({
          id: task.id,
          name: task.taskName,
          dueDate: task.dueDate?.toISOString().split("T")[0] || "N/A",
          dueTime: task.dueTime || "Any time",
        })),
        charts: {
          monthlyDonations: monthBuckets.map((b) => ({ month: b.month, amount: b.amount })),
          volunteerGrowth: monthBuckets.map((b) => ({ month: b.month, new: b.newVolunteers })),
        },
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch { }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching non-profit dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage }, "Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
