/**
 * app/api/site/[slug]/blog/[id]/engage/route.ts
 * Reader engagement on a published article: reactions, bookmarks and poll votes.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { publicBlogWhere } from "@/lib/blog/contentService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";

type Params = { params: Promise<{ slug: string; id: string }> };

const visitorIdSchema = z.string().trim().min(8, "visitorId is required").max(100);
const engageSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("react"),
    visitorId: visitorIdSchema,
    type: z.enum(["LIKE", "HEART", "INSIGHTFUL", "CLAP"]).default("LIKE"),
  }),
  z.object({ action: z.literal("bookmark"), visitorId: visitorIdSchema }),
  z.object({
    action: z.literal("vote"),
    visitorId: visitorIdSchema,
    pollId: objectIdSchema,
    optionId: z.string().min(1).max(100),
  }),
]);

async function openArticle(request: NextRequest, params: Params["params"]) {
  const ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  const { slug, id } = await params;
  const company = isValidObjectId(id) ? await findCompanyCached(slug, "lean") : null;
  const blog = company
    ? await prisma.blog.findFirst({ where: { ...publicBlogWhere(company.id), id }, select: { id: true } })
    : null;
  if (!company || !blog) return NextResponse.json({ error: "Article not found" }, { status: 404 });
  return { companyId: company.id as string, blogId: blog.id };
}

const isDuplicate = (e: any) => e?.code === "P2002";

export async function GET(request: NextRequest, { params }: Params) {
  try {
    const found = await openArticle(request, params);
    if (found instanceof NextResponse) return found;
    const { blogId } = found;
    const visitorId = request.nextUrl.searchParams.get("visitorId") || "";

    const [reactionsCount, bookmarksCount, userReaction, userBookmark] = await Promise.all([
      prisma.blogReaction.count({ where: { blogId } }),
      prisma.blogBookmark.count({ where: { blogId } }),
      visitorId ? prisma.blogReaction.findFirst({ where: { blogId, visitorId } }) : null,
      visitorId ? prisma.blogBookmark.findFirst({ where: { blogId, visitorId } }) : null,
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

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const found = await openArticle(request, params);
    if (found instanceof NextResponse) return found;
    const { companyId, blogId } = found;

    const parsed = await parseJsonBody(request, engageSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    const { visitorId } = body;
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id || null;

    if (body.action === "react") {
      const { type } = body;
      const removed = await prisma.blogReaction.deleteMany({ where: { blogId, visitorId, type } });
      if (removed.count === 0) {
        await prisma.blogReaction
          .create({ data: { blogId, companyId, userId, visitorId, type } })
          .catch((e) => {
            if (!isDuplicate(e)) throw e;
          });
      }
      const reactionsCount = await prisma.blogReaction.count({ where: { blogId } });
      return NextResponse.json({ success: true, active: removed.count === 0, reactionsCount });
    }

    if (body.action === "bookmark") {
      const removed = await prisma.blogBookmark.deleteMany({ where: { blogId, visitorId } });
      if (removed.count === 0) {
        await prisma.blogBookmark
          .create({ data: { blogId, companyId, userId, visitorId } })
          .catch((e) => {
            if (!isDuplicate(e)) throw e;
          });
      }
      const bookmarksCount = await prisma.blogBookmark.count({ where: { blogId } });
      return NextResponse.json({ success: true, active: removed.count === 0, bookmarksCount });
    }

    const { pollId, optionId } = body;
    const poll = await prisma.blogPoll.findFirst({ where: { id: pollId, blogId } });
    if (!poll) return NextResponse.json({ error: "Poll not found" }, { status: 404 });
    if (poll.closesAt && poll.closesAt <= new Date()) {
      return NextResponse.json({ error: "This poll is closed" }, { status: 400 });
    }
    const choices = Array.isArray(poll.options) ? (poll.options as any[]) : [];
    if (!choices.some((o) => o?.id === optionId)) {
      return NextResponse.json({ error: "Unknown poll option" }, { status: 400 });
    }
    await prisma.blogPollVote.upsert({
      where: { pollId_visitorId: { pollId, visitorId } },
      create: { pollId, optionId, visitorId, userId },
      update: { optionId },
    });
    const totalVotes = await prisma.blogPollVote.count({ where: { pollId } });
    return NextResponse.json({ success: true, totalVotes });
  } catch (error) {
    console.error("[PUBLIC_BLOG_ENGAGE_POST]", error);
    return NextResponse.json({ error: "Failed to record engagement" }, { status: 500 });
  }
}
