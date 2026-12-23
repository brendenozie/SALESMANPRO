/**
 * app/api/admin/[slug]/blog-comments/route.ts
 * Reader comments: list, moderate, reply, and choose which comments wait for approval.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { authorizeBlogAdmin } from "@/lib/blog/access";
import { COMMENT_POLICIES, getCommentPolicy, notifyCommentReply, setCommentPolicy } from "@/lib/blog/comments";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const STATUSES = ["PENDING", "APPROVED", "HIDDEN", "SPAM", "DELETED"] as const;
const moderateSchema = z.object({ commentId: objectIdSchema, status: z.enum(STATUSES) });
const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reply"),
    commentId: objectIdSchema,
    content: z.string().trim().min(1, "Write a reply first").max(2000),
  }),
  z.object({ action: z.literal("set_policy"), policy: z.enum(COMMENT_POLICIES) }),
]);

const options = { requireAuth: true, requireTenant: false, requireRateLimit: true };

export const GET = withApiHandler(async (request, context) => {
  try {
    const { slug } = await context.params;
    const auth = await authorizeBlogAdmin(context.user, slug, "MODERATE_COMMENTS");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { companyId } = auth;

    const q = new URL(request.url).searchParams;
    const status = q.get("status");
    const blogId = q.get("blogId");
    const page = Math.max(1, parseInt(q.get("page") || "1", 10) || 1);
    const limit = 50;
    const ofStore = { blog: { companyId, isDeleted: false } };
    const where = {
      ...ofStore,
      ...(status === "REPORTED"
        ? { reportCount: { gt: 0 }, status: { not: "DELETED" } }
        : STATUSES.includes(status as any)
          ? { status: status as string }
          : { status: { not: "DELETED" } }),
      ...(blogId && objectIdSchema.safeParse(blogId).success ? { blogId } : {}),
    };

    const [comments, total, pending, policy] = await Promise.all([
      prisma.comment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          blog: { select: { id: true, title: true, slug: true } },
          user: { select: { id: true, name: true, email: true, image: true } },
          parent: { select: { id: true, authorName: true, content: true } },
        },
      }),
      prisma.comment.count({ where }),
      prisma.comment.count({ where: { ...ofStore, status: "PENDING" } }),
      getCommentPolicy(companyId),
    ]);

    return NextResponse.json({
      success: true,
      comments,
      pending,
      policy,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("[ADMIN_BLOG_COMMENTS_GET]", error);
    return NextResponse.json({ error: "Failed to load comments" }, { status: 500 });
  }
}, options);

export const PATCH = withApiHandler(async (request, context) => {
  try {
    const { slug } = await context.params;
    const auth = await authorizeBlogAdmin(context.user, slug, "MODERATE_COMMENTS");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const parsed = await parseJsonBody(request, moderateSchema);
    if (!parsed.success) return parsed.response;
    const { commentId, status } = parsed.data;

    const existing = await prisma.comment.findFirst({
      where: { id: commentId, blog: { companyId: auth.companyId } },
      select: { id: true, status: true },
    });
    if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    const comment = await prisma.comment.update({
      where: { id: commentId },
      // A moderator has judged the reports, so they start again from zero.
      data: { status, ...(status === "APPROVED" ? { reportCount: 0, reports: [] } : {}) },
    });
    if (status === "APPROVED" && existing.status !== "APPROVED") void notifyCommentReply(commentId);

    return NextResponse.json({ success: true, comment });
  } catch (error) {
    console.error("[ADMIN_BLOG_COMMENTS_PATCH]", error);
    return NextResponse.json({ error: "Failed to moderate comment" }, { status: 500 });
  }
}, options);

export const POST = withApiHandler(async (request, context) => {
  try {
    const { slug } = await context.params;
    const auth = await authorizeBlogAdmin(context.user, slug, "MODERATE_COMMENTS");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { access, companyId } = auth;

    const parsed = await parseJsonBody(request, postSchema);
    if (!parsed.success) return parsed.response;

    if (parsed.data.action === "set_policy") {
      await setCommentPolicy(companyId, parsed.data.policy);
      return NextResponse.json({ success: true, policy: parsed.data.policy });
    }

    const { commentId, content } = parsed.data;
    const target = await prisma.comment.findFirst({
      where: { id: commentId, status: { not: "DELETED" }, blog: { companyId } },
      select: { id: true, blogId: true, parentId: true, status: true },
    });
    if (!target) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    // Answering a waiting comment publishes it, or readers would see a reply to nothing.
    if (target.status !== "APPROVED") {
      await prisma.comment.update({ where: { id: target.id }, data: { status: "APPROVED" } });
    }
    const comment = await prisma.comment.create({
      data: {
        blogId: target.blogId,
        companyId,
        parentId: target.parentId || target.id,
        userId: access.userId,
        authorName: access.userName || auth.company.name,
        content: content.replace(/<[^>]*>/g, ""),
        status: "APPROVED",
      },
    });
    void notifyCommentReply(comment.id);
    return NextResponse.json({ success: true, comment }, { status: 201 });
  } catch (error) {
    console.error("[ADMIN_BLOG_COMMENTS_POST]", error);
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }
}, options);
