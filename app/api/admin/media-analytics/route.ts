import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

export const GET = withApiHandler(async (request: Request, context: any) => {
  const companyId = context.companyId;

  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const { searchParams } = new URL(request.url);
  const rangeDays = Math.min(90, Math.max(7, parseInt(searchParams.get("range") || "30", 10) || 30));

  const cacheKey = buildTenantCacheKey(companyId, "media-analytics", { rangeDays });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const now = new Date();
  const rangeStart = new Date(now.getTime() - rangeDays * 24 * 60 * 60 * 1000);
  const rangeStartStr = rangeStart.toISOString().split("T")[0];
  const chartDays = Math.min(rangeDays, 30);
  const chartStartStr = new Date(now.getTime() - chartDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];

  const [
    companyRecord,
    totalVideos,
    totalArticles,
    totalAlbums,
    photoAlbumCount,
    podcastCount,
    totalConsumers,
    purchases,
    videoViewsAgg,
    videoList,
    dailyMetrics,
    podcastDailyMetrics,
    podcastList,
    interactionEvents,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true },
    }),
    prisma.video.count({ where: { companyId } }),
    prisma.blog.count({ where: { companyId } }),
    prisma.videoAlbum.count({ where: { companyId } }),
    prisma.photoAlbum.count({ where: { companyId } }),
    prisma.podcast.count({ where: { companyId } }),
    prisma.consumer.count({ where: { companyId } }),
    prisma.contentAccess.findMany({
      where: {
        companyId,
        paymentStatus: "COMPLETED",
        createdAt: { gte: rangeStart },
      },
      select: { amount: true, currency: true, createdAt: true },
    }),
    prisma.video.aggregate({
      where: { companyId },
      _sum: { views: true },
    }),
    prisma.video.findMany({
      where: { companyId },
      select: { id: true, title: true, views: true },
      orderBy: { views: "desc" },
      take: 5,
    }),
    prisma.blogDailyMetric.findMany({
      where: { companyId, date: { gte: rangeStartStr } },
      orderBy: { date: "asc" },
    }),
    prisma.podcastDailyMetric.findMany({
      where: { companyId, date: { gte: rangeStartStr } },
      select: {
        podcastId: true,
        date: true,
        impressions: true,
        playStarts: true,
        completions: true,
        likes: true,
      },
    }),
    prisma.podcast.findMany({
      where: { companyId },
      select: { id: true, title: true },
      take: 200,
    }),
    prisma.productInteractionEvent.findMany({
      where: {
        companyId,
        createdAt: { gte: rangeStart },
      },
      select: { createdAt: true, eventType: true },
      take: 2500,
    }),
  ]);

  const currency = companyRecord?.currency || "KES";
  const totalRevenue = purchases.reduce((acc, p) => acc + (p.amount || 0), 0);

  const totalVideoViews = videoViewsAgg._sum.views || 0;
  const metricViews = dailyMetrics.reduce((acc, m) => acc + (m.views || 0), 0);
  const podcastImpressions = podcastDailyMetrics.reduce((acc, m) => acc + (m.impressions || 0), 0);
  const podcastPlays = podcastDailyMetrics.reduce((acc, m) => acc + (m.playStarts || 0), 0);
  const podcastCompletions = podcastDailyMetrics.reduce((acc, m) => acc + (m.completions || 0), 0);
  const podcastLikes = podcastDailyMetrics.reduce((acc, m) => acc + (m.likes || 0), 0);
  const podcastCompletionRatePct =
    podcastPlays > 0 ? Math.round((podcastCompletions / podcastPlays) * 100) : null;

  const podcastTitleMap = new Map(podcastList.map((p) => [p.id, p.title || "Untitled Episode"]));
  const episodeStatsMap = new Map<string, { playStarts: number; completions: number; likes: number }>();
  for (const m of podcastDailyMetrics) {
    const cur = episodeStatsMap.get(m.podcastId) || { playStarts: 0, completions: 0, likes: 0 };
    cur.playStarts += m.playStarts || 0;
    cur.completions += m.completions || 0;
    cur.likes += m.likes || 0;
    episodeStatsMap.set(m.podcastId, cur);
  }
  const topEpisodes = Array.from(episodeStatsMap.entries())
    .map(([id, s]) => ({
      id,
      title: podcastTitleMap.get(id) || "Podcast Episode",
      playStarts: s.playStarts,
      completions: s.completions,
      likes: s.likes,
      completionRatePct: s.playStarts > 0 ? Math.round((s.completions / s.playStarts) * 100) : 0,
    }))
    .sort((a, b) => b.playStarts - a.playStarts)
    .slice(0, 5);

  const totalViews = totalVideoViews + metricViews + podcastPlays;

  const dailyViewsMap: Record<string, number> = {};
  for (let i = chartDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dateStr = d.toISOString().split("T")[0];
    dailyViewsMap[dateStr] = 0;
  }

  dailyMetrics.forEach((m) => {
    const dStr = typeof m.date === "string" ? m.date.slice(0, 10) : String(m.date);
    if (dStr >= chartStartStr && dailyViewsMap[dStr] !== undefined) {
      dailyViewsMap[dStr] += m.views || 0;
    }
  });

  podcastDailyMetrics.forEach((m) => {
    const dStr = typeof m.date === "string" ? m.date.slice(0, 10) : String(m.date);
    if (dStr >= chartStartStr && dailyViewsMap[dStr] !== undefined) {
      dailyViewsMap[dStr] += m.playStarts || 0;
    }
  });

  interactionEvents.forEach((ev) => {
    const dStr = ev.createdAt.toISOString().split("T")[0];
    if (dailyViewsMap[dStr] !== undefined) {
      dailyViewsMap[dStr] += 1;
    }
  });

  const dailyViewsData = Object.entries(dailyViewsMap).map(([date, value]) => ({
    date,
    value,
  }));

  const topContentCategories = videoList.map((v) => v.title || "Untitled Video");
  const topContentData = videoList.map((v) => v.views || 0);

  const payload = {
    rangeDays,
    currency,
    overview: [
      {
        title: "Total Views & Plays",
        value: totalViews.toLocaleString(),
        gradient: "from-blue-600 to-indigo-700",
      },
      {
        title: "Total Content",
        value: (totalVideos + totalArticles + photoAlbumCount + podcastCount).toLocaleString(),
        gradient: "from-emerald-600 to-teal-700",
      },
      {
        title: "Subscribers & Consumers",
        value: totalConsumers.toLocaleString(),
        gradient: "from-purple-600 to-pink-700",
      },
      {
        title: `Content Revenue (${rangeDays}d)`,
        value: `${currency} ${totalRevenue.toLocaleString()}`,
        gradient: "from-amber-600 to-orange-700",
      },
    ],
    dailyViewsData,
    topContent: {
      categories: topContentCategories.length > 0 ? topContentCategories : ["No published videos yet"],
      data: topContentData.length > 0 ? topContentData : [0],
    },
    formatBreakdown: {
      labels: ["Videos", "Articles", "Photo Albums", "Podcasts"],
      data: [totalVideos, totalArticles, photoAlbumCount, podcastCount],
    },
    podcastTelemetry: {
      impressions: podcastImpressions,
      playStarts: podcastPlays,
      completions: podcastCompletions,
      likes: podcastLikes,
      completionRatePct: podcastCompletionRatePct,
      topEpisodes,
    },
    recentPurchasesCount: purchases.length,
    totalVideos,
    totalArticles,
    totalAlbums,
    photoAlbumCount,
    podcastCount,
  };

  try {
    await cacheSet(cacheKey, payload, 30);
  } catch (e) {}

  return formatResponse(true, payload, "Analytics fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { podcastId: "podcast" } });
