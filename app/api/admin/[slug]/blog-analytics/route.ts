/**
 * app/api/admin/[slug]/blog-analytics/route.ts
 * Real database-backed Content & Editorial Analytics API (zero fabricated metrics).
 */
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { authorizeBlogAdmin } from "@/lib/blog/access";
import { fetchWithCache, buildTenantCacheKey } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;

    const authRes = await authorizeBlogAdmin(user, slug, "VIEW_ANALYTICS");
    if (!authRes.ok) return NextResponse.json({ error: authRes.error }, { status: authRes.status });

    const { searchParams } = new URL(request.url);
    const days = Math.min(365, Math.max(1, parseInt(searchParams.get("days") || "30", 10) || 30));
    const category = searchParams.get("category");
    const authorId = searchParams.get("authorId");

    const cacheKey = buildTenantCacheKey(authRes.companyId, "blog-analytics", {
      days,
      category: category || "ALL",
      authorId: authorId || "ALL",
    });

    const payload = await fetchWithCache(
      cacheKey,
      async () => {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        const startStr = startDate.toISOString().slice(0, 10);

        const blogWhere: any = {
          companyId: authRes.companyId,
          isDeleted: false,
          ...(category ? { OR: [{ category }, { categories: { has: category } }] } : {}),
          ...(authorId ? { authorId } : {}),
        };

    const blogs = await prisma.blog.findMany({
      where: blogWhere,
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        category: true,
        authorId: true,
        authorName: true,
        publishedAt: true,
      },
      take: 500,
    });

    const blogIds = blogs.map((b) => b.id);
    const inPeriod = { gte: startDate };
    const [dailyMetrics, commentCount, reactionCount, subscriberCount, newSubscribers, newEnquiries, sales] = await Promise.all([
      blogIds.length
        ? prisma.blogDailyMetric.findMany({
          where: { companyId: authRes.companyId, blogId: { in: blogIds }, date: { gte: startStr } },
          orderBy: { date: "asc" },
          take: 5000,
        })
        : [],
      prisma.comment.count({ where: { blog: { companyId: authRes.companyId }, status: "APPROVED" } }),
      prisma.blogReaction.count({ where: { companyId: authRes.companyId } }),
      prisma.newsletterSubscriber.count({ where: { companyId: authRes.companyId, status: "ACTIVE" } }),
      prisma.newsletterSubscriber.count({ where: { companyId: authRes.companyId, status: "ACTIVE", createdAt: inPeriod } }),
      prisma.inquiry.count({ where: { companyId: authRes.companyId, receivedAt: inPeriod } }),
      prisma.contentAccess.findMany({
        where: { companyId: authRes.companyId, contentId: { in: blogIds }, paymentStatus: "COMPLETED", createdAt: inPeriod },
        select: { contentId: true, amount: true },
        take: 5000,
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    for (const b of blogs) {
      statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;
    }

    let totalViews = 0;
    let totalReads = 0;
    let totalLikes = 0;
    let totalShares = 0;
    let totalBookmarks = 0;
    let totalRevenue = 0;

    const perBlog = new Map<string, { views: number; reads: number; likes: number; shares: number; revenue: number }>();
    const timeline = new Map<string, { date: string; views: number; reads: number; likes: number; shares: number }>();

    for (const m of dailyMetrics) {
      totalViews += m.views;
      totalReads += m.reads;
      totalLikes += m.likes;
      totalShares += m.shares;
      totalBookmarks += m.bookmarks;

      const bAgg = perBlog.get(m.blogId) || { views: 0, reads: 0, likes: 0, shares: 0, revenue: 0 };
      bAgg.views += m.views;
      bAgg.reads += m.reads;
      bAgg.likes += m.likes;
      bAgg.shares += m.shares;
      perBlog.set(m.blogId, bAgg);

      const dAgg = timeline.get(m.date) || { date: m.date, views: 0, reads: 0, likes: 0, shares: 0 };
      dAgg.views += m.views;
      dAgg.reads += m.reads;
      dAgg.likes += m.likes;
      dAgg.shares += m.shares;
      timeline.set(m.date, dAgg);
    }

    // Confirmed payments only.
    for (const sale of sales) {
      const amount = sale.amount || 0;
      totalRevenue += amount;
      const agg = perBlog.get(sale.contentId) || { views: 0, reads: 0, likes: 0, shares: 0, revenue: 0 };
      agg.revenue += amount;
      perBlog.set(sale.contentId, agg);
    }

    const topArticles = blogs
      .map((b) => ({
        ...b,
        ...(perBlog.get(b.id) || { views: 0, reads: 0, likes: 0, shares: 0, revenue: 0 }),
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 10);

        return {
          success: true,
          periodDays: days,
          summary: {
            totalArticles: blogs.length,
            published: statusCounts.PUBLISHED || 0,
            drafts: statusCounts.DRAFT || 0,
            pendingReview: (statusCounts.SUBMITTED || 0) + (statusCounts.UNDER_REVIEW || 0),
            scheduled: statusCounts.SCHEDULED || 0,
            archived: statusCounts.ARCHIVED || 0,
            totalViews,
            totalReads,
            readCompletionRate: totalViews > 0 ? Math.round((totalReads / totalViews) * 100) : 0,
            totalLikes,
            totalReactions: reactionCount,
            totalShares,
            totalBookmarks,
            approvedComments: commentCount,
            activeSubscribers: subscriberCount,
            newSubscribers,
            newEnquiries,
            paywallRevenue: totalRevenue,
          },
          timeline: Array.from(timeline.values()),
          topArticles,
        };
      },
      { ttlSeconds: 60, swrSeconds: 30 },
    );

    const res = NextResponse.json(payload);
    res.headers.set("Cache-Control", "private, s-maxage=60, stale-while-revalidate=30");
    return res;
  } catch (error) {
    console.error("[ADMIN_BLOG_ANALYTICS_GET]", error);
    return NextResponse.json({ error: "Failed to load blog analytics" }, { status: 500 });
  }
},
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

