/**
 * app/api/site/[slug]/blog/[id]/comments/route.ts
 * Public & Authenticated Blog Comments API with threaded replies,
 * XSS sanitization, rate limiting, and abuse reporting.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { NotificationService } from "@/lib/notifications/notificationService";
import { EmailService } from "@/lib/email/emailService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
const commentRateLimit = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = commentRateLimit.get(key);
  if (!entry || now > entry.resetAt) {
    commentRateLimit.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count += 1;
  return true;
}

function sanitizeText(input: string): string {
  return input
    .replace(/<[^>]*>/g, "")
    .replace(/javascript:/gi, "")
    .trim()
    .slice(0, 2000);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  const _ip = (_request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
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

    const comments = await prisma.comment.findMany({
      take: 500,
      where: {
        blogId: id,
        blog: { companyId: company.id, status: "PUBLISHED", isDeleted: false },
        status: "APPROVED",
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        blogId: true,
        parentId: true,
        authorName: true,
        content: true,
        likes: true,
        createdAt: true,
        user: { select: { id: true, name: true, image: true } },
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
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!checkRateLimit(`${ip}:${id}`)) {
      return NextResponse.json({ error: "Rate limit exceeded. Please wait a minute." }, { status: 429 });
    }

    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const blog = await prisma.blog.findFirst({
      where: { id, companyId: company.id, status: "PUBLISHED", isDeleted: false },
      select: { id: true, companyId: true, title: true, slug: true, authorId: true },
    });
    if (!blog) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const cleanContent = sanitizeText(String(body.content || ""));
    if (cleanContent.length < 2) {
      return NextResponse.json({ error: "Comment cannot be empty" }, { status: 400 });
    }

    const authorName = user?.name || sanitizeText(String(body.authorName || "Guest Reader")).slice(0, 80);
    const authorEmail = user?.email || (body.authorEmail ? String(body.authorEmail).trim().slice(0, 120) : null);

    const comment = await prisma.comment.create({
      data: {
        blogId: blog.id,
        companyId: company.id,
        parentId: body.parentId || null,
        userId: user?.id || null,
        authorName,
        authorEmail,
        content: cleanContent,
        status: "APPROVED",
      },
    });

    // Fire-and-forget unified notifications for moderators/authors and parent comment replies
    void (async () => {
      try {
        await NotificationService.publishEvent({
          eventType: "BLOG_COMMENT_CREATED",
          severity: "INFO",
          scope: "STORE",
          companyId: company.id,
          title: `New comment on "${blog.title}"`,
          message: `${authorName}: ${cleanContent.slice(0, 140)}`,
          actionUrl: `/admin/${slug}/blogs?tab=comments`,
          resourceType: "comment",
          resourceId: comment.id,
          actorId: user?.id,
          recipientPolicy: {
            type: "COMPANY_ADMINS",
            ...(user?.id ? { excludeUserIds: [user.id] } : {}),
          },
          channels: ["IN_APP"],
          idempotencyKey: `blog-comment:${comment.id}`,
        });

        if (body.parentId) {
          const parent = await prisma.comment.findUnique({
            where: { id: String(body.parentId) },
            select: { userId: true, authorEmail: true, authorName: true },
          });
          if (parent?.userId && parent.userId !== user?.id) {
            await NotificationService.publishEvent({
              eventType: "BLOG_COMMENT_REPLY",
              severity: "INFO",
              scope: "STORE",
              companyId: company.id,
              title: `New reply on "${blog.title}"`,
              message: `${authorName} replied: ${cleanContent.slice(0, 140)}`,
              actionUrl: `/site/${slug}/blog/listings/${blog.slug || blog.id}`,
              resourceType: "comment",
              resourceId: comment.id,
              actorId: user?.id,
              recipientPolicy: {
                type: "SPECIFIC_USERS",
                userIds: [parent.userId],
              },
              channels: ["IN_APP", "EMAIL"],
              idempotencyKey: `blog-reply:${comment.id}`,
            });
          } else if (parent?.authorEmail && parent.authorEmail !== authorEmail) {
            const esc = (s: string) =>
              String(s || "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;");
            await EmailService.sendEmail({
              tenantType: "STORE",
              companyId: company.id,
              template: "CUSTOM_NEWSLETTER",
              recipient: parent.authorEmail,
              data: {
                subject: `New reply to your comment on "${blog.title}"`,
                htmlContent: `<p>Hi ${esc(parent.authorName || "Reader")},</p><p><strong>${esc(authorName)}</strong> replied to your comment on <em>${esc(blog.title)}</em>:</p><blockquote>${esc(cleanContent)}</blockquote>`,
              },
              idempotencyKey: `blog-reply-email:${comment.id}`,
            });
          }
        }
      } catch (notifyErr) {
        console.warn("[BLOG_COMMENT_NOTIFY_WARN]", notifyErr);
      }
    })();

    return NextResponse.json(
      {
        success: true,
        comment: {
          id: comment.id,
          blogId: comment.blogId,
          parentId: comment.parentId,
          authorName,
          authorImage: user?.image || null,
          content: comment.content,
          likes: 0,
          createdAt: comment.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[PUBLIC_BLOG_COMMENTS_POST]", error);
    return NextResponse.json({ error: "Failed to post comment" }, { status: 500 });
  }
}

export async function PATCH(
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

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { commentId, reason, visitorId } = parsedBody.data as any;
    if (!commentId) return NextResponse.json({ error: "commentId is required" }, { status: 400 });

    const existing = await prisma.comment.findFirst({
      where: { id: commentId, blogId: id, blog: { companyId: company.id } },
    });
    if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const reporterKey = String(visitorId || ip);
    const prevReports = Array.isArray(existing.reports) ? (existing.reports as any[]) : [];
    const alreadyReported = prevReports.some((r) => r?.reporterKey === reporterKey);
    if (alreadyReported) {
      return NextResponse.json({ success: true, message: "Report already recorded." });
    }

    const nextReportCount = (existing.reportCount || 0) + 1;

    await prisma.comment.update({
      where: { id: commentId },
      data: {
        reportCount: nextReportCount,
        reports: [
          ...prevReports,
          { reporterKey, reason: String(reason || "Inappropriate"), at: new Date().toISOString() },
        ],
        ...(nextReportCount >= 3 ? { status: "PENDING" } : {}),
      },
    });

    return NextResponse.json({ success: true, reported: true });
  } catch (error) {
    console.error("[PUBLIC_BLOG_COMMENTS_REPORT]", error);
    return NextResponse.json({ error: "Failed to report comment" }, { status: 500 });
  }
}

