import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { resolveEditorialAccess } from "@/lib/blog/access";

export const GET = withApiHandler(
  async (_request, { params, user }) => {
    const rawCompanyIdentifier = params?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier);
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const authRes = await resolveAuthorizedCompany(user, companyRecord.id);
    if (!authRes.authorized || !authRes.companyId) {
      return formatResponse(false, null, authRes.error || "Forbidden", authRes.status);
    }

    const companyId = authRes.companyId;
    const userId = user?.id;
    const access = await resolveEditorialAccess(user, companyId);
    if (!access.can("VIEW_ANALYTICS")) {
      return formatResponse(false, null, "You do not have permission to view this dashboard", 403);
    }

    try {
      const now = new Date();
      const thirtyDaysAgo = new Date(now);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const startDateStr = thirtyDaysAgo.toISOString().slice(0, 10);

      const cacheKey = buildTenantCacheKey(companyId, "blog-dashboard", { userId });
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

      const [
        totalPosts,
        publishedPosts,
        draftPosts,
        pendingReviewPosts,
        scheduledPosts,
        subscribers,
        pendingComments,
        dailyMetrics,
        tasks,
      ] = await Promise.all([
        prisma.blog.count({ where: { companyId, isDeleted: false } }),
        prisma.blog.count({ where: { companyId, isDeleted: false, status: "PUBLISHED" } }),
        prisma.blog.count({ where: { companyId, isDeleted: false, status: "DRAFT" } }),
        prisma.blog.count({
          where: {
            companyId,
            isDeleted: false,
            status: { in: ["SUBMITTED", "UNDER_REVIEW"] },
          },
        }),
        prisma.blog.count({ where: { companyId, isDeleted: false, status: "SCHEDULED" } }),
        prisma.newsletterSubscriber.count({ where: { companyId, status: "ACTIVE" } }),
        prisma.comment.count({ where: { blog: { companyId }, status: "PENDING" } }),
        prisma.blogDailyMetric.findMany({
          where: { companyId, date: { gte: startDateStr } },
          orderBy: { date: "asc" },
        }),
        prisma.task.findMany({
          where: {
            assignedToId: userId,
            companyId,
            status: { in: ["PENDING", "IN_PROGRESS"] },
          },
          take: 5,
          orderBy: { dueDate: "asc" },
          select: { id: true, taskName: true, dueDate: true, dueTime: true },
        }),
      ]);

      // Aggregate real daily metrics
      const byDate = new Map<string, { views: number; reads: number; likes: number; shares: number }>();
      let monthlyViews = 0;
      let totalLikes = 0;
      let totalShares = 0;

      for (const m of dailyMetrics) {
        monthlyViews += m.views;
        totalLikes += m.likes;
        totalShares += m.shares;
        const cur = byDate.get(m.date) || { views: 0, reads: 0, likes: 0, shares: 0 };
        cur.views += m.views;
        cur.reads += m.reads;
        cur.likes += m.likes;
        cur.shares += m.shares;
        byDate.set(m.date, cur);
      }

      const labels = Array.from(byDate.keys());
      const values = labels.map((d) => byDate.get(d)!.views);
      const likesSeries = labels.map((d) => byDate.get(d)!.likes);
      const sharesSeries = labels.map((d) => byDate.get(d)!.shares);

      const responseData = {
        metrics: {
          totalPosts,
          publishedPosts,
          draftPosts,
          pendingReviewPosts,
          scheduledPosts,
          subscribers,
          pendingComments,
          monthlyViews,
          totalLikes,
          totalShares,
        },
        tasks: tasks.map((task) => ({
          id: task.id,
          name: task.taskName,
          dueDate: task.dueDate?.toISOString().split("T")[0] || "N/A",
          dueTime: task.dueTime || "Any time",
        })),
        charts: {
          trafficOverview: { labels, values },
          engagementMetrics: { labels, likes: likesSeries, shares: sharesSeries },
        },
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch { }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching blog dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage }, "Error", 500);
    }
  },
  { requireAuth: true }
);
