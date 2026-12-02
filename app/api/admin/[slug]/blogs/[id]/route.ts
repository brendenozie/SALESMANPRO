/**
 * app/api/admin/[slug]/blogs/[id]/route.ts
 * Single-article editorial operations:
 * - GET: full article with revisions, editorialComments, auditLogs, socialPosts
 * - PATCH: autosave (with optimistic concurrency), transition status, restore revision, duplicate
 * - DELETE: soft delete with permission check
 */
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";
import { canDeleteArticle, canMutateArticle, hasEditorialPermission } from "@/lib/blog/permissions";
import { autosaveBlog, duplicateBlog, restoreBlogRevision, invalidateBlogCaches } from "@/lib/blog/contentService";
import { transitionBlogStatus } from "@/lib/blog/lifecycle";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid article ID is required" }, { status: 400 });
      }

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const blog = await prisma.blog.findFirst({
      where: { id, companyId: authRes.companyId, isDeleted: false },
      include: {
        seo: true,
        author: { select: { id: true, name: true, image: true } },
        revisions: { orderBy: { version: "desc" }, take: 25 },
        editorialComments: { orderBy: { createdAt: "desc" }, take: 50 },
        auditLogs: { orderBy: { createdAt: "desc" }, take: 50 },
        socialPosts: {
          orderBy: { createdAt: "desc" },
          include: { publications: true },
        },
      },
    });

    if (!blog) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    return NextResponse.json({ success: true, blog });
  } catch (error) {
    console.error("[ADMIN_BLOG_DETAIL_ERROR]", error);
    return NextResponse.json({ error: "Failed to load article" }, { status: 500 });
  }
},
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const PATCH = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid article ID is required" }, { status: 400 });
      }

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const action = body.action as string;

    const existing = await prisma.blog.findFirst({
      where: {
        id,
        companyId: authRes.companyId,
        ...(action === "restore_trash" ? { isDeleted: true } : { isDeleted: false }),
      },
      select: { id: true, authorId: true, assignedToId: true },
    });
    if (!existing) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    if (action === "autosave") {
      if (
        !canMutateArticle({
          role: user?.role,
          userId: user?.id,
          articleAuthorId: existing.authorId,
          articleAssignedToId: existing.assignedToId,
        })
      ) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const res = await autosaveBlog({
        blogId: id,
        companyId: authRes.companyId,
        expectedVersion: body.expectedVersion,
        title: body.title,
        content: body.content,
        excerpt: body.excerpt,
        blocks: body.blocks,
        actorId: user?.id,
        actorName: user?.name,
      });
      return NextResponse.json({ success: true, ...res }, { status: res.conflict ? 409 : 200 });
    }

    if (action === "transition") {
      const res = await transitionBlogStatus({
        blogId: id,
        companyId: authRes.companyId,
        targetStatus: body.targetStatus,
        actorId: user?.id,
        actorName: user?.name,
        actorRole: user?.role,
        note: body.note,
        scheduledAt: body.scheduledAt,
        timezone: body.timezone,
      });
      await invalidateBlogCaches(authRes.companyId, slug);
      return NextResponse.json({ success: true, ...res });
    }

    if (action === "restore") {
      if (
        !canMutateArticle({
          role: user?.role,
          userId: user?.id,
          articleAuthorId: existing.authorId,
          articleAssignedToId: existing.assignedToId,
        })
      ) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const blog = await restoreBlogRevision({
        blogId: id,
        revisionId: body.revisionId,
        companyId: authRes.companyId,
        actorId: user?.id,
        actorName: user?.name,
        actorRole: user?.role,
      });
      return NextResponse.json({ success: true, blog });
    }

    if (action === "duplicate") {
      if (!hasEditorialPermission(user?.role, "CREATE_CONTENT")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const blog = await duplicateBlog({
        blogId: id,
        companyId: authRes.companyId,
        actorId: user?.id,
        actorName: user?.name,
      });
      return NextResponse.json({ success: true, blog }, { status: 201 });
    }

    if (action === "editorial_comment") {
      const canComment =
        hasEditorialPermission(user?.role, "CREATE_CONTENT") ||
        hasEditorialPermission(user?.role, "REVIEW_SUBMISSION") ||
        hasEditorialPermission(user?.role, "EDIT_ANY");
      if (!canComment) {
        return NextResponse.json({ error: "Forbidden: cannot post editorial notes" }, { status: 403 });
      }
      const trimmedContent = String(body.content || "").trim();
      if (!trimmedContent) {
        return NextResponse.json({ error: "Editorial comment content is required" }, { status: 400 });
      }
      const comment = await prisma.blogEditorialComment.create({
        data: {
          blogId: id,
          companyId: authRes.companyId,
          authorId: user?.id || null,
          authorName: user?.name || "Staff",
          content: trimmedContent,
          type: body.type || "COMMENT",
        },
      });
      return NextResponse.json({ success: true, editorialComment: comment }, { status: 201 });
    }

    if (action === "restore_trash") {
      if (!canDeleteArticle({ role: user?.role, userId: user?.id, articleAuthorId: existing.authorId })) {
        return NextResponse.json({ error: "Forbidden: cannot restore this article" }, { status: 403 });
      }
      const restored = await prisma.$transaction(async (tx) => {
        const saved = await tx.blog.update({
          where: { id },
          data: { isDeleted: false, deletedAt: null, status: "DRAFT", published: false },
        });
        await tx.blogAuditLog.create({
          data: {
            blogId: id,
            companyId: authRes.companyId,
            actorId: user?.id || null,
            actorName: user?.name || null,
            actorRole: user?.role || null,
            action: "RESTORED_FROM_TRASH",
            toStatus: "DRAFT",
          },
        });
        return saved;
      });
      await invalidateBlogCaches(authRes.companyId, slug);
      return NextResponse.json({ success: true, blog: restored });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error: any) {
    console.error("[ADMIN_BLOG_PATCH_ERROR]", error);
    const status = error?.message?.startsWith("Forbidden") ? 403 : 400;
    return NextResponse.json({ error: status === 403 ? "Forbidden" : "Failed to update article" }, { status });
  }
},
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const DELETE = withApiHandler(
  async (_request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid article ID is required" }, { status: 400 });
      }

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const existing = await prisma.blog.findFirst({
      where: { id, companyId: authRes.companyId, isDeleted: false },
      select: { id: true, authorId: true, status: true },
    });
    if (!existing) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    if (!canDeleteArticle({ role: user?.role, userId: user?.id, articleAuthorId: existing.authorId })) {
      return NextResponse.json({ error: "Forbidden: cannot delete this article" }, { status: 403 });
    }

    await prisma.$transaction([
      prisma.blog.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date(), published: false },
      }),
      prisma.blogAuditLog.create({
        data: {
          blogId: id,
          companyId: authRes.companyId,
          actorId: user?.id || null,
          actorName: user?.name || null,
          actorRole: user?.role || null,
          action: "SOFT_DELETED",
          fromStatus: existing.status,
        },
      }),
    ]);

    await invalidateBlogCaches(authRes.companyId, slug);
    return NextResponse.json({ success: true, deleted: true });
  } catch (error) {
    console.error("[ADMIN_BLOG_DELETE_ERROR]", error);
    return NextResponse.json({ error: "Failed to delete article" }, { status: 500 });
  }
},
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

