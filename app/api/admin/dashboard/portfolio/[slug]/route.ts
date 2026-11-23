import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

const getStartOfDay = (date: Date) => {
  const newDate = new Date(date);
  newDate.setHours(0, 0, 0, 0);
  return newDate;
};

export const GET = withApiHandler(
  async (_request, { params, user }) => {
    const rawCompanyIdentifier = params?.slug as string;

    const scope = await resolveAuthorizedCompany(user, rawCompanyIdentifier);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(
        false,
        { message: scope.error || "Forbidden" },
        scope.error || "Forbidden",
        scope.status || 403
      );
    }

    const companyId = scope.companyId;
    const userId = user?.id;

    if (!userId) {
      return formatResponse(false, { message: "User not authenticated" }, "Unauthorized", 401);
    }

    try {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const todayStart = getStartOfDay(now);
      const weekEnd = new Date(todayStart);
      weekEnd.setDate(weekEnd.getDate() + 7);

      const cacheKey = buildTenantCacheKey(companyId, "portfolio", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const [totalProjects, totalSkills, testimonials, inquiriesThisMonth, upcomingMeetings, tasks] =
        await Promise.all([
          prisma.project.count({ where: { companyId } }).catch(() => 0),
          prisma.marketplaceListings.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
          prisma.testimonial.count({ where: { companyId, status: "APPROVED" } }).catch(() => 0),
          prisma.inquiry
            .count({
              where: { companyId, receivedAt: { gte: monthStart } },
            })
            .catch(() => 0),
          prisma.appointment
            .count({
              where: {
                companyId,
                status: "SCHEDULED",
                date: { gte: todayStart, lte: weekEnd },
              },
            })
            .catch(() => 0),
          prisma.task
            .findMany({
              where: {
                companyId,
                status: { in: ["PENDING", "IN_PROGRESS"] },
                dueDate: { gte: todayStart, lte: weekEnd },
              },
              take: 3,
              orderBy: { dueDate: "asc" },
              select: { id: true, taskName: true, dueDate: true, dueTime: true },
            })
            .catch(() => []),
        ]);

      const monthLabel = now.toLocaleDateString("en-US", { month: "short" });
      const monthlyProjectViews = [{ month: monthLabel, views: totalProjects }];
      const inquiriesTrend = [{ month: monthLabel, count: inquiriesThisMonth }];

      const responseData = {
        metrics: {
          totalProjects,
          totalSkills,
          testimonials,
          inquiriesThisMonth,
          upcomingMeetings,
        },
        tasks: tasks.map((task) => ({
          id: task.id,
          name: task.taskName,
          dueDate: task.dueDate?.toISOString().split("T")[0] || "",
          dueTime: task.dueTime || "Any time",
        })),
        charts: {
          monthlyProjectViews,
          inquiriesTrend,
        },
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Failed to cache portfolio dashboard data:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching portfolio dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage });
    }
  },
  { requireAuth: true }
);
