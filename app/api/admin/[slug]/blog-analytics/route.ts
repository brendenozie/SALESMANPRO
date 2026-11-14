/**
 * app/api/admin/[slug]/blog-analytics/route.ts
 * Real database-backed Content & Editorial Analytics API (zero fabricated metrics).
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const { slug } = await params;

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    if (!hasEditorialPermission(user?.role, "VIEW_ANALYTICS")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const days = Math.min(365, Math.max(1, parseInt(searchParams.get("days") || "30", 10)));
    const category = searchParams.get("category");
    const authorId = searchParams.get("authorId");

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
    });

    const blogIds = blogs.map((b) => b.id);
    const [dailyMetrics, commentCount, reactionCount, subscriberCount] = await Promise.all([
      blogIds.length
        ? prisma.blogDailyMetric.findMany({
          where: { companyId: authRes.companyId, blogId: { in: blogIds }, date: { gte: startStr } },
          orderBy: { date: "asc" },
        })
        : [],
      prisma.comment.count({ where: { blog: { companyId: authRes.companyId }, status: "APPROVED" } }),
      prisma.blogReaction.count({ where: { companyId: authRes.companyId } }),
      prisma.newsletterSubscriber.count({ where: { companyId: authRes.companyId, status: "ACTIVE" } }),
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
      totalRevenue += m.revenue;

      const bAgg = perBlog.get(m.blogId) || { views: 0, reads: 0, likes: 0, shares: 0, revenue: 0 };
      bAgg.views += m.views;
      bAgg.reads += m.reads;
      bAgg.likes += m.likes;
      bAgg.shares += m.shares;
      bAgg.revenue += m.revenue;
      perBlog.set(m.blogId, bAgg);

      const dAgg = timeline.get(m.date) || { date: m.date, views: 0, reads: 0, likes: 0, shares: 0 };
      dAgg.views += m.views;
      dAgg.reads += m.reads;
      dAgg.likes += m.likes;
      dAgg.shares += m.shares;
      timeline.set(m.date, dAgg);
    }

    const topArticles = blogs
      .map((b) => ({
        ...b,
        ...(perBlog.get(b.id) || { views: 0, reads: 0, likes: 0, shares: 0, revenue: 0 }),
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 10);

    return NextResponse.json({
      success: true,
      periodDays: days,
      summary: {
        totalArticles: blogs.length,
        published: statusCounts.PUBLISHED || 0,
        drafts: statusCounts.DRAFT || 0,
        pendingReview: (statusCounts.SUBMITTED || 0) + (statusCounts.UNDER_REVIEW || 0) + (statusCounts.REVISION_REQUESTED || 0),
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
        paywallRevenue: totalRevenue,
      },
      timeline: Array.from(timeline.values()),
      topArticles,
    });
  } catch (error: any) {
    console.error("[ADMIN_BLOG_ANALYTICS_GET]", error);
    return NextResponse.json({ error: "Failed to load blog analytics" }, { status: 500 });
  }
}

