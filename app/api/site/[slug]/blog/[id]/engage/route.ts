/**
 * app/api/site/[slug]/blog/[id]/engage/route.ts
 * Reader engagement endpoint: Reactions, Bookmarks, and Poll Votes.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug, id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const visitorId = request.nextUrl.searchParams.get("visitorId") || "";
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const [reactionsCount, bookmarksCount, userReaction, userBookmark] = await Promise.all([
      prisma.blogReaction.count({ where: { blogId: id, companyId: company.id } }),
      prisma.blogBookmark.count({ where: { blogId: id, companyId: company.id } }),
      visitorId
        ? prisma.blogReaction.findFirst({ where: { blogId: id, visitorId } })
        : null,
      visitorId
        ? prisma.blogBookmark.findFirst({ where: { blogId: id, visitorId } })
        : null,
    ]);

    return NextResponse.json({
      success: true,
      reactionsCount,
      bookmarksCount,
      hasReacted: Boolean(userReaction),
      hasBookmarked: Boolean(userBookmark),
    });
  } catch (error) {
    console.error("[PUBLIC_BLOG_ENGAGE_GET]", error);
    return NextResponse.json({ error: "Failed to fetch engagement" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug, id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const blog = await prisma.blog.findFirst({
      where: { id, companyId: company.id, status: "PUBLISHED", isDeleted: false },
      select: { id: true },
    });
    if (!blog) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id || null;
    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const visitorId = String(body.visitorId || userId || "anon").slice(0, 100);
    const action = body.action as "react" | "bookmark" | "vote";

    if (action === "react") {
      const type = String(body.type || "LIKE").toUpperCase();
      const existing = await prisma.blogReaction.findUnique({
        where: { blogId_visitorId_type: { blogId: id, visitorId, type } },
      });
      if (existing) {
        await prisma.blogReaction.delete({ where: { id: existing.id } });
      } else {
        await prisma.blogReaction.create({
          data: { blogId: id, companyId: company.id, userId, visitorId, type },
        });
      }
      const reactionsCount = await prisma.blogReaction.count({ where: { blogId: id, companyId: company.id } });
      return NextResponse.json({ success: true, active: !existing, reactionsCount });
    }

    if (action === "bookmark") {
      const existing = await prisma.blogBookmark.findUnique({
        where: { blogId_visitorId: { blogId: id, visitorId } },
      });
      if (existing) {
        await prisma.blogBookmark.delete({ where: { id: existing.id } });
      } else {
        await prisma.blogBookmark.create({
          data: { blogId: id, companyId: company.id, userId, visitorId },
        });
      }
      const bookmarksCount = await prisma.blogBookmark.count({ where: { blogId: id, companyId: company.id } });
      return NextResponse.json({ success: true, active: !existing, bookmarksCount });
    }

    if (action === "vote" && body.pollId && body.optionId) {
      await prisma.blogPollVote.upsert({
        where: { pollId_visitorId: { pollId: body.pollId, visitorId } },
        create: { pollId: body.pollId, optionId: body.optionId, visitorId, userId },
        update: { optionId: body.optionId },
      });
      const votes = await prisma.blogPollVote.findMany({
        take: 1000,
        where: { pollId: body.pollId },
        select: { optionId: true },
      });
      return NextResponse.json({ success: true, totalVotes: votes.length });
    }

    return NextResponse.json({ error: "Unsupported engagement action" }, { status: 400 });
  } catch (error) {
    console.error("[PUBLIC_BLOG_ENGAGE_POST]", error);
    return NextResponse.json({ error: "Failed to record engagement" }, { status: 500 });
  }
}

