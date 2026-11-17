import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { resolveMediaProfile } from "@/lib/media/mediaProfile";

export const GET = withApiHandler(
  async (_request, { params, user }) => {
    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const rawCompanyIdentifier = resolvedParams?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier || "");
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true, slug: true, currency: true, themeSettings: true },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const authRes = await resolveAuthorizedCompany(user as any, companyRecord.id);
    if (!authRes.authorized || !authRes.companyId) {
      return formatResponse(
        false,
        { message: authRes.error || "Forbidden: Tenant access denied" },
        "Forbidden",
        authRes.status || 403
      );
    }

    const companyId = companyRecord.id;
    const userId = user?.id;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "media", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      const weekEnd = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000);

      const [
        totalVideos,
        queuedVideos,
        totalArticles,
        totalPhotoAlbums,
        totalPodcasts,
        activeConsumers,
        contentRevenueAgg,
        billingRevenueAgg,
        premieresScheduled,
        tasks,
        dailyBlogMetrics,
        recentInteractions,
      ] = await Promise.all([
        prisma.video.count({ where: { companyId } }),
        prisma.video.count({
          where: { companyId, status: { in: ["DRAFT", "PROCESSING"] } },
        }),
        prisma.blog.count({ where: { companyId } }),
        prisma.photoAlbum.count({ where: { companyId } }),
        prisma.podcast.count({ where: { companyId } }),
        prisma.consumer.count({ where: { companyId } }),
        prisma.contentAccess.aggregate({
          _sum: { amount: true },
          where: {
            companyId,
            paymentStatus: "COMPLETED",
            createdAt: { gte: monthStart },
          },
        }),
        prisma.billingTransaction.aggregate({
          _sum: { amount: true },
          where: {
            companyId,
            transactionDate: { gte: monthStart },
            status: "COMPLETED",
          },
        }),
        prisma.content.count({
          where: { companyId, status: "Scheduled", publishDate: { gte: now } },
        }),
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
        prisma.blogDailyMetric.findMany({
          where: { companyId, date: { gte: sevenDaysAgoStr } },
          select: { date: true, views: true },
        }),
        prisma.productInteractionEvent.findMany({
          where: { companyId, createdAt: { gte: sevenDaysAgo } },
          select: { createdAt: true },
          take: 1500,
        }),
      ]);

      // Build real 7-day trend series
      const dayBuckets: Record<string, number> = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        dayBuckets[d.toISOString().split("T")[0]] = 0;
      }
      dailyBlogMetrics.forEach((m) => {
        const key = typeof m.date === "string" ? m.date.slice(0, 10) : String(m.date);
        if (dayBuckets[key] !== undefined) dayBuckets[key] += m.views || 0;
      });
      recentInteractions.forEach((ev) => {
        const key = ev.createdAt.toISOString().split("T")[0];
        if (dayBuckets[key] !== undefined) dayBuckets[key] += 1;
      });

      const viewerTrends = Object.entries(dayBuckets).map(([date, views]) => ({
        label: new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short" }),
        views,
      }));

      const revenueThisMonth =
        (contentRevenueAgg._sum.amount || 0) + (billingRevenueAgg._sum.amount || 0);

      const responseData = {
        metrics: {
          totalVideos,
          queuedVideos,
          totalArticles,
          totalPhotoAlbums,
          totalPodcasts,
          activeSubscribers: activeConsumers,
          revenueThisMonth,
          premieresScheduled,
          currency: companyRecord.currency || "KES",
        },
        viewerTrends,
        distribution: [
          { label: "Videos", count: totalVideos },
          { label: "Articles", count: totalArticles },
          { label: "Galleries", count: totalPhotoAlbums },
          { label: "Podcasts", count: totalPodcasts },
        ],
        mediaProfile: resolveMediaProfile(companyRecord.themeSettings),
        tasks: tasks.map((task) => ({
          id: task.id,
          name: task.taskName,
          dueDate:
            task.dueDate?.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            }) || "Today",
          dueTime: task.dueTime || "Any time",
        })),
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch {}

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching media dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(
        false,
        { message: "Failed to fetch dashboard data", error: errorMessage },
        "Error",
        500
      );
    }
  },
  { requireAuth: true }
);
