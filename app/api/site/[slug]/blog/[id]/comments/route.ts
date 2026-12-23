/**
 * app/api/site/[slug]/blog/[id]/comments/route.ts
 * Reader comments on a published article: read, post (with moderation) and report.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { NotificationService } from "@/lib/notifications/notificationService";
import { publicBlogWhere } from "@/lib/blog/contentService";
import { getCommentPolicy, initialCommentStatus, notifyCommentReply } from "@/lib/blog/comments";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";

type Params = { params: Promise<{ slug: string; id: string }> };

const stripTags = (input: string) => input.replace(/<[^>]*>/g, "").trim();

const commentSchema = z.object({
  content: z.string().max(5000).transform(stripTags).pipe(z.string().min(2, "Write a comment first").max(2000, "Comments can be up to 2,000 characters")),
  authorName: z.string().max(200).optional().nullable(),
  authorEmail: z.union([z.literal(""), z.string().trim().email("Enter a valid email address").max(120)]).optional().nullable(),
  parentId: objectIdSchema.optional().nullable(),
  /** Hidden field. People leave it empty; form-filling bots do not. */
  website: z.string().max(500).optional().nullable(),
});

const reportSchema = z.object({
  commentId: objectIdSchema,
  reason: z.string().max(300).optional(),
});

const clientIp = (request: NextRequest) =>
  (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();

async function openArticle(slug: string, id: string) {
  if (!isValidObjectId(id)) return null;
  const company = await findCompanyCached(slug, "lean");
  if (!company) return null;
  const blog = await prisma.blog.findFirst({
    where: { ...publicBlogWhere(company.id), id },
    select: { id: true, title: true, slug: true, authorId: true },
  });
  return blog && { company, blog };
}

export async function GET(request: NextRequest, { params }: Params) {
  if (!rateLimit(clientIp(request), TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  try {
    const { slug, id } = await params;
    const found = await openArticle(slug, id);
    if (!found) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    const comments = await prisma.comment.findMany({
      take: 500,
      where: { blogId: found.blog.id, status: "APPROVED" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        blogId: true,
        parentId: true,
        authorName: true,
        content: true,
        likes: true,
        createdAt: true,
        user: { select: { name: true, image: true } },
      },
    });

    // Never expose authorEmail publicly
    const formatted = comments.map((c) => ({
      id: c.id,
      blogId: c.blogId,
      parentId: c.parentId,
      authorName: c.user?.name || c.authorName || "Reader",
      authorImage: c.user?.image || null,
      content: c.content,
      likes: c.likes,
      createdAt: c.createdAt.toISOString(),
    }));

    return NextResponse.json({ success: true, comments: formatted });
  } catch (error) {
    console.error("[PUBLIC_BLOG_COMMENTS_GET]", error);
    return NextResponse.json({ error: "Failed to load comments" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { slug, id } = await params;
    if (!rateLimit(`blog-comment:${clientIp(request)}`, 5, 60_000)) {
      return NextResponse.json({ error: "You are commenting too quickly. Please wait a minute." }, { status: 429 });
    }
    const found = await openArticle(slug, id);
    if (!found) return NextResponse.json({ error: "Article not found" }, { status: 404 });
    const { company, blog } = found;

    const parsed = await parseJsonBody(request, commentSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    // A reply must answer a visible comment on this same article.
    if (body.parentId) {
      const parent = await prisma.comment.findFirst({
        where: { id: body.parentId, blogId: blog.id, status: "APPROVED" },
        select: { id: true },
      });
      if (!parent) return NextResponse.json({ error: "That comment is no longer available" }, { status: 400 });
    }

    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const authorName = user?.name || stripTags(body.authorName || "").slice(0, 80) || "Guest Reader";
    const status = initialCommentStatus({
      policy: await getCommentPolicy(company.id),
      signedIn: Boolean(user?.id),
      content: body.content,
      trapFilled: Boolean(body.website),
    });

    const comment = await prisma.comment.create({
      data: {
        blogId: blog.id,
        companyId: company.id,
        parentId: body.parentId || null,
        userId: user?.id || null,
        authorName,
        authorEmail: user?.email || body.authorEmail || null,
        content: body.content,
        status,
      },
    });

    if (status !== "SPAM") {
      void NotificationService.publishEvent({
        eventType: "BLOG_COMMENT_CREATED",
        severity: "INFO",
        scope: "STORE",
        companyId: company.id,
        title: status === "PENDING" ? `Comment waiting for approval on "${blog.title}"` : `New comment on "${blog.title}"`,
        message: `${authorName}: ${body.content.slice(0, 140)}`,
        actionUrl: `/admin/${company.slug}/blogs?tab=comments`,
        resourceType: "comment",
        resourceId: comment.id,
        actorId: user?.id,
        recipientPolicy: {
          type: "COMPANY_ADMINS",
          ...(blog.authorId ? { userIds: [blog.authorId] } : {}),
          ...(user?.id ? { excludeUserIds: [user.id] } : {}),
        },
        channels: ["IN_APP"],
        idempotencyKey: `blog-comment:${comment.id}`,
      }).catch((err) => console.warn("[BLOG_COMMENT_NOTIFY_WARN]", err));
      if (body.parentId) void notifyCommentReply(comment.id);
    }

    const visible = status === "APPROVED";
    return NextResponse.json(
      {
        success: true,
        // Spam gets the same answer as a held comment, so a bot learns nothing.
        status: visible ? "APPROVED" : "PENDING",
        message: visible ? "Your comment is live." : "Thanks. Your comment will appear once it has been approved.",
        comment: visible
          ? {
              id: comment.id,
              blogId: comment.blogId,
              parentId: comment.parentId,
              authorName,
              authorImage: user?.image || null,
              content: comment.content,
              likes: 0,
              createdAt: comment.createdAt.toISOString(),
            }
          : null,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[PUBLIC_BLOG_COMMENTS_POST]", error);
    return NextResponse.json({ error: "Failed to post comment" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { slug, id } = await params;
    const ip = clientIp(request);
    if (!rateLimit(`blog-report:${ip}`, 10, 60_000)) {
      return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
    }
    const found = await openArticle(slug, id);
    if (!found) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    const parsed = await parseJsonBody(request, reportSchema);
    if (!parsed.success) return parsed.response;
    const { commentId, reason } = parsed.data;

    const existing = await prisma.comment.findFirst({
      where: { id: commentId, blogId: found.blog.id, status: "APPROVED" },
    });
    if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    // Counted per account or address. An id sent by the browser would let one person hide any comment.
    const session = await getServerSession(authOptions);
    const reporterKey = (session?.user as any)?.id || `ip:${ip}`;
    const prevReports = Array.isArray(existing.reports) ? (existing.reports as any[]) : [];
    if (prevReports.some((r) => r?.reporterKey === reporterKey)) {
      return NextResponse.json({ success: true, reported: true });
    }

    const reports = [
      ...prevReports,
      { reporterKey, reason: reason || "Inappropriate", at: new Date().toISOString() },
    ];
    await prisma.comment.update({
      where: { id: commentId },
      data: {
        reportCount: reports.length,
        reports,
        ...(reports.length >= 3 ? { status: "PENDING" } : {}),
      },
    });

    return NextResponse.json({ success: true, reported: true });
  } catch (error) {
    console.error("[PUBLIC_BLOG_COMMENTS_REPORT]", error);
    return NextResponse.json({ error: "Failed to report comment" }, { status: 500 });
  }
}
