/**
 * app/api/admin/[slug]/blogs/[id]/route.ts
 * Single-article editorial operations:
 * - GET: full article with revisions, editorialComments, auditLogs, socialPosts and the moves this person may make
 * - PATCH: autosave (with optimistic concurrency), transition status, assign, restore revision, duplicate
 * - DELETE: soft delete with permission check
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { authorizeBlogAdmin } from "@/lib/blog/access";
import {
  LIVE_STATUSES,
  LOCKED_STATUSES,
  autosaveBlog,
  duplicateBlog,
  invalidateBlogCaches,
  restoreBlogRevision,
} from "@/lib/blog/contentService";
import {
  EditorialError,
  allowedTransitions,
  isCompanyMember,
  notifyAssignment,
  transitionBlogStatus,
} from "@/lib/blog/lifecycle";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("autosave"),
    expectedVersion: z.number().int().optional(),
    title: z.string().max(300).optional(),
    content: z.string().max(500_000).optional(),
    excerpt: z.string().max(1000).optional().nullable(),
    blocks: z.any().optional(),
  }),
  z.object({
    action: z.literal("transition"),
    targetStatus: z.enum([
      "IDEA", "ASSIGNED", "DRAFT", "SUBMITTED", "UNDER_REVIEW", "REVISION_REQUESTED",
      "APPROVED", "SCHEDULED", "PUBLISHED", "UPDATED", "ARCHIVED", "REJECTED",
    ]),
    note: z.string().max(2000).optional().nullable(),
    scheduledAt: z.string().optional().nullable(),
    timezone: z.string().max(80).optional().nullable(),
  }),
  z.object({
    action: z.literal("assign"),
    assignedToId: objectIdSchema.nullable(),
    deadline: z.string().optional().nullable(),
    editorialBrief: z.string().max(5000).optional().nullable(),
  }),
  z.object({ action: z.literal("restore"), revisionId: objectIdSchema }),
  z.object({ action: z.literal("duplicate") }),
  z.object({ action: z.literal("editorial_comment"), content: z.string().trim().min(1, "Write a note first").max(5000) }),
  z.object({ action: z.literal("restore_trash") }),
]);

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function open(context: any) {
  const { slug, id } = await context.params;
  if (!isValidObjectId(id)) return { ok: false as const, status: 400, error: "Valid article ID is required" };
  const auth = await authorizeBlogAdmin(context.user, slug);
  return auth.ok ? { ...auth, id: id as string } : auth;
}

export const GET = withApiHandler(
  async (_request, context) => {
    try {
      const auth = await open(context);
      if (!auth.ok) return fail(auth.error, auth.status);
      const { access, companyId, id } = auth;

      const blog = await prisma.blog.findFirst({
        where: { id, companyId, isDeleted: false, AND: [access.visibleArticles] },
        include: {
          seo: true,
          author: { select: { id: true, name: true, image: true } },
          revisions: { orderBy: { createdAt: "desc" }, take: 25 },
          editorialComments: { orderBy: { createdAt: "desc" }, take: 50 },
          auditLogs: { orderBy: { createdAt: "desc" }, take: 50 },
          socialPosts: {
            orderBy: { createdAt: "desc" },
            include: { publications: true },
          },
        },
      });
      if (!blog) return fail("Article not found", 404);

      const assignee = blog.assignedToId
        ? await prisma.user.findUnique({ where: { id: blog.assignedToId }, select: { id: true, name: true } })
        : null;

      return NextResponse.json({
        success: true,
        blog: { ...blog, assignee },
        permissions: {
          canEdit: access.canEdit(blog),
          canDelete: access.canDelete(blog),
          canAssign: access.can("EDIT_ANY"),
          canDistribute: access.can("PUBLISH_SOCIAL"),
          transitions: allowedTransitions(access, blog),
        },
      });
    } catch (error) {
      console.error("[ADMIN_BLOG_DETAIL_ERROR]", error);
      return fail("Failed to load article", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const PATCH = withApiHandler(
  async (request, context) => {
    try {
      const auth = await open(context);
      if (!auth.ok) return fail(auth.error, auth.status);
      const { access, companyId, id } = auth;

      const parsed = await parseJsonBody(request, patchSchema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data;

      const existing = await prisma.blog.findFirst({
        where: {
          id,
          companyId,
          isDeleted: body.action === "restore_trash",
          AND: [access.visibleArticles],
        },
        select: { id: true, authorId: true, assignedToId: true, status: true, title: true, version: true },
      });
      if (!existing) return fail("Article not found", 404);

      const actor = { actorId: access.userId, actorName: access.userName };

      switch (body.action) {
        case "autosave": {
          if (!access.canEdit(existing)) return fail("You do not have permission to edit this article", 403);
          const res = await autosaveBlog({
            blogId: id,
            companyId,
            expectedVersion: body.expectedVersion,
            title: body.title,
            content: body.content,
            excerpt: body.excerpt,
            blocks: body.blocks,
            ...actor,
          });
          return NextResponse.json({ success: true, ...res }, { status: res.conflict ? 409 : 200 });
        }

        case "transition": {
          const res = await transitionBlogStatus({
            access,
            blogId: id,
            targetStatus: body.targetStatus,
            note: body.note,
            scheduledAt: body.scheduledAt,
            timezone: body.timezone,
          });
          await invalidateBlogCaches(companyId);
          return NextResponse.json({ success: true, ...res });
        }

        case "assign": {
          if (!access.can("EDIT_ANY")) return fail("You do not have permission to assign articles", 403);
          if (body.assignedToId && !(await isCompanyMember(companyId, body.assignedToId))) {
            return fail("That person is not part of this company", 400);
          }
          const deadline = body.deadline ? new Date(body.deadline) : null;
          if (deadline && isNaN(deadline.getTime())) return fail("Invalid deadline", 400);
          const blog = await prisma.blog.update({
            where: { id },
            data: {
              assignedToId: body.assignedToId,
              ...(body.deadline !== undefined ? { deadline } : {}),
              ...(body.editorialBrief !== undefined ? { editorialBrief: body.editorialBrief || null } : {}),
              ...(body.assignedToId && existing.status === "IDEA" ? { status: "ASSIGNED" as const } : {}),
            },
          });
          await prisma.blogAuditLog.create({
            data: {
              blogId: id,
              companyId,
              ...actor,
              actorRole: access.role,
              action: body.assignedToId ? "ASSIGNED" : "UNASSIGNED",
              details: { assignedToId: body.assignedToId },
            },
          });
          if (body.assignedToId && body.assignedToId !== existing.assignedToId) {
            void notifyAssignment(blog, access);
          }
          return NextResponse.json({ success: true, blog });
        }

        case "restore": {
          const needed = LIVE_STATUSES.includes(existing.status)
            ? "PUBLISH_ARTICLE"
            : LOCKED_STATUSES.includes(existing.status)
              ? "APPROVE_ARTICLE"
              : null;
          if (!access.canEdit(existing) || (needed && !access.can(needed))) {
            return fail("You do not have permission to restore this version", 403);
          }
          const blog = await restoreBlogRevision({
            blogId: id,
            revisionId: body.revisionId,
            companyId,
            ...actor,
            actorRole: access.role,
          });
          return NextResponse.json({ success: true, blog });
        }

        case "duplicate": {
          if (!access.can("CREATE_CONTENT")) return fail("You do not have permission to create articles", 403);
          const blog = await duplicateBlog({ blogId: id, companyId, ...actor });
          return NextResponse.json({ success: true, blog }, { status: 201 });
        }

        case "editorial_comment": {
          const comment = await prisma.blogEditorialComment.create({
            data: {
              blogId: id,
              companyId,
              authorId: access.userId,
              authorName: access.userName || "Staff",
              content: body.content,
              type: "COMMENT",
            },
          });
          return NextResponse.json({ success: true, editorialComment: comment }, { status: 201 });
        }

        case "restore_trash": {
          if (!access.canDelete(existing)) return fail("You do not have permission to restore this article", 403);
          const restored = await prisma.$transaction(async (tx) => {
            const saved = await tx.blog.update({
              where: { id },
              data: { isDeleted: false, deletedAt: null, status: "DRAFT", published: false },
            });
            await tx.blogAuditLog.create({
              data: {
                blogId: id,
                companyId,
                ...actor,
                actorRole: access.role,
                action: "RESTORED_FROM_TRASH",
                toStatus: "DRAFT",
              },
            });
            return saved;
          });
          await invalidateBlogCaches(companyId);
          return NextResponse.json({ success: true, blog: restored });
        }
      }
    } catch (error: any) {
      if (error instanceof EditorialError) return fail(error.message, error.status);
      if (error?.message === "Revision not found") return fail(error.message, 404);
      console.error("[ADMIN_BLOG_PATCH_ERROR]", error);
      return fail("Failed to update article", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const DELETE = withApiHandler(
  async (_request, context) => {
    try {
      const auth = await open(context);
      if (!auth.ok) return fail(auth.error, auth.status);
      const { access, companyId, id } = auth;

      const existing = await prisma.blog.findFirst({
        where: { id, companyId, isDeleted: false, AND: [access.visibleArticles] },
        select: { id: true, authorId: true, status: true },
      });
      if (!existing) return fail("Article not found", 404);
      // Deleting a live article takes it off the website, so it needs the right to unpublish.
      if (
        !access.canDelete(existing) ||
        (LIVE_STATUSES.includes(existing.status) && !access.can("PUBLISH_ARTICLE"))
      ) {
        return fail("You do not have permission to delete this article", 403);
      }

      await prisma.$transaction([
        prisma.blog.update({
          where: { id },
          data: { isDeleted: true, deletedAt: new Date(), published: false },
        }),
        prisma.blogAuditLog.create({
          data: {
            blogId: id,
            companyId,
            actorId: access.userId,
            actorName: access.userName,
            actorRole: access.role,
            action: "SOFT_DELETED",
            fromStatus: existing.status,
          },
        }),
      ]);

      await invalidateBlogCaches(companyId);
      return NextResponse.json({ success: true, deleted: true });
    } catch (error) {
      console.error("[ADMIN_BLOG_DELETE_ERROR]", error);
      return fail("Failed to delete article", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
