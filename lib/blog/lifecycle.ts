/**
 * lib/blog/lifecycle.ts
 *
 * Authoritative Publishing State Machine for SalesmanPro Blog & Content Platform.
 * Lifecycle:
 *   IDEA -> ASSIGNED -> DRAFT -> SUBMITTED -> UNDER_REVIEW ->
 *   REVISION_REQUESTED -> APPROVED -> SCHEDULED -> PUBLISHED -> UPDATED -> ARCHIVED
 *   (+ REJECTED from review/submission states)
 *
 * Enforces role authorization, idempotent publishing, revision preservation,
 * and immutable audit logging.
 */

import prisma from "@/server/db/prismadb";
import { BlogStatus } from "@prisma/client";
import { NotificationService } from "@/lib/notifications/notificationService";
import { EditorialAction } from "./permissions";
import { findReviewerIds, type EditorialAccess } from "./access";
import {
  LIVE_STATUSES,
  LOCKED_STATUSES,
  UpsertBlogInput,
  invalidateBlogCaches,
  saveArticleCopy,
  upsertBlog,
} from "./contentService";
import { sanitizeArticleHtml } from "./sanitize";

export const VALID_TRANSITIONS: Record<BlogStatus, BlogStatus[]> = {
  IDEA: ["ASSIGNED", "DRAFT", "ARCHIVED"],
  ASSIGNED: ["DRAFT", "IDEA", "ARCHIVED"],
  DRAFT: ["SUBMITTED", "APPROVED", "SCHEDULED", "PUBLISHED", "ARCHIVED"],
  SUBMITTED: ["UNDER_REVIEW", "REVISION_REQUESTED", "APPROVED", "REJECTED", "DRAFT"],
  UNDER_REVIEW: ["REVISION_REQUESTED", "APPROVED", "REJECTED", "DRAFT"],
  REVISION_REQUESTED: ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "ARCHIVED"],
  APPROVED: ["SCHEDULED", "PUBLISHED", "DRAFT", "ARCHIVED"],
  SCHEDULED: ["PUBLISHED", "DRAFT", "APPROVED", "ARCHIVED"],
  PUBLISHED: ["UPDATED", "DRAFT", "ARCHIVED"],
  UPDATED: ["PUBLISHED", "ARCHIVED", "DRAFT"],
  ARCHIVED: ["DRAFT", "PUBLISHED"],
  REJECTED: ["DRAFT", "ARCHIVED"],
};

/** An error whose message is safe to show, with the HTTP status it maps to. */
export class EditorialError extends Error {
  constructor(message: string, public status: 400 | 403 | 404 | 409 = 400) {
    super(message);
  }
}

type ArticleState = {
  status: BlogStatus;
  authorId?: string | null;
  assignedToId?: string | null;
};

/** The right needed to change signed-off text. Null when anyone who may edit the article may save. */
function lockPermission(status: BlogStatus): EditorialAction | null {
  if (LIVE_STATUSES.includes(status)) return "PUBLISH_ARTICLE";
  return LOCKED_STATUSES.includes(status) ? "APPROVE_ARTICLE" : null;
}

/** Whether this person may move this article to `to`. Every status has a rule; there is no default allow. */
export function mayMoveTo(access: EditorialAccess, article: ArticleState, to: BlogStatus): boolean {
  const from = article.status;
  switch (to) {
    case "SUBMITTED":
      return access.can("SUBMIT_REVIEW") && access.canEdit(article);
    case "UNDER_REVIEW":
    case "REJECTED":
      return access.can("REVIEW_SUBMISSION");
    case "REVISION_REQUESTED":
      return access.can("REQUEST_REVISION");
    case "APPROVED":
      return access.can("APPROVE_ARTICLE");
    case "SCHEDULED":
      return access.can("SCHEDULE_ARTICLE");
    case "PUBLISHED":
    case "UPDATED":
      return access.can("PUBLISH_ARTICLE");
    case "ARCHIVED":
      return access.can("ARCHIVE_ARTICLE");
    case "ASSIGNED":
      return access.can("EDIT_ANY");
    case "IDEA":
    case "DRAFT": {
      // Taking an article back to draft unpublishes or un-approves it.
      const needed = lockPermission(from);
      return needed ? access.can(needed) : access.canEdit(article);
    }
    default:
      return false;
  }
}

export function allowedTransitions(access: EditorialAccess, article: ArticleState): BlogStatus[] {
  return (VALID_TRANSITIONS[article.status] || []).filter((to) => mayMoveTo(access, article, to));
}

/**
 * The single save path for the editor and both article APIs. Enforces who may edit, who may change
 * signed-off text and which status results, then tells the people who need to act.
 */
export async function saveArticle(
  access: EditorialAccess,
  input: Omit<UpsertBlogInput, "companyId" | "actorId" | "actorName" | "actorRole">,
): Promise<{ blog: any; heldForReview: boolean; status: BlogStatus }> {
  const { companyId } = access;
  const requested = (input.status || "DRAFT") as BlogStatus;
  if (!Object.values(BlogStatus).includes(requested)) {
    throw new EditorialError("Unknown article status");
  }

  const existing = input.id
    ? await prisma.blog.findFirst({ where: { id: input.id, companyId, isDeleted: false } })
    : null;
  if (input.id && !existing) throw new EditorialError("Article not found", 404);

  if (existing ? !access.canEdit(existing) : !access.can("CREATE_CONTENT")) {
    throw new EditorialError(
      existing ? "You do not have permission to edit this article" : "You do not have permission to create articles",
      403,
    );
  }

  // Only an editor may hand work to someone, and only to a person in this company.
  const assignment: Partial<UpsertBlogInput> = { assignedToId: undefined, reviewerId: undefined };
  if (access.can("EDIT_ANY")) {
    for (const key of ["assignedToId", "reviewerId"] as const) {
      const id = input[key];
      if (!id) continue;
      if (!(await isCompanyMember(companyId, id))) {
        throw new EditorialError("That person is not part of this company");
      }
      assignment[key] = id;
    }
  }

  const needed = existing && lockPermission(existing.status);
  if (existing && needed && !access.can(needed)) {
    // Someone without publishing rights revised signed-off text. Readers keep what was approved.
    await saveArticleCopy({
      blog: existing,
      title: input.title,
      content: sanitizeArticleHtml(input.content || ""),
      excerpt: input.excerpt,
      blocks: input.blocks,
      status: "SUBMITTED",
      changeSummary: "Proposed change",
      isAutosave: false,
      actorId: access.userId,
      actorName: access.userName,
    });
    await notifyReviewers(existing, access, `Proposed change to "${existing.title}"`,
      `${access.userName || "A contributor"} proposed a change. Compare it in the article's revision history.`);
    return { blog: existing, heldForReview: true, status: existing.status };
  }

  const state: ArticleState = existing || {
    status: requested === "DRAFT" ? "IDEA" : "DRAFT",
    authorId: access.userId,
  };
  let status = requested;
  if (!existing || requested !== existing.status) {
    if (!mayMoveTo(access, state, requested)) {
      // Asking to go live without the right to means "send it for review".
      if (["PUBLISHED", "SCHEDULED", "APPROVED"].includes(requested) && mayMoveTo(access, state, "SUBMITTED")) {
        status = "SUBMITTED";
      } else {
        throw new EditorialError(`You cannot move this article to ${requested}`, 403);
      }
    }
  }
  if (status === "SCHEDULED") {
    const at = input.scheduledAt ? new Date(input.scheduledAt) : existing?.scheduledAt;
    if (!at || isNaN(at.getTime())) throw new EditorialError("Choose a date and time to publish");
  }

  const blog = await upsertBlog({
    ...input,
    ...assignment,
    companyId,
    status,
    authorId: existing ? undefined : access.userId,
    actorId: access.userId,
    actorName: access.userName,
    actorRole: access.role,
  });

  if (existing) {
    // The saved article replaces whatever autosave had kept for this person.
    await prisma.blogRevision.deleteMany({
      where: { blogId: existing.id, companyId, authorId: access.userId, isAutosave: true, changeSummary: "Unsaved edits" },
    });
  }
  if (!existing || existing.status !== status) {
    void notifyEditorialStatus({ blog, to: status, actorId: access.userId, actorName: access.userName });
  }
  return { blog, heldForReview: false, status };
}

export async function isCompanyMember(companyId: string, userId: string): Promise<boolean> {
  if (!/^[0-9a-fA-F]{24}$/.test(userId)) return false;
  const [owner, user, staff] = await Promise.all([
    prisma.company.findFirst({ where: { id: companyId, userId }, select: { id: true } }),
    prisma.user.findFirst({ where: { id: userId, companyId }, select: { id: true } }),
    prisma.staffProfile.findFirst({ where: { companyId, userId, employmentStatus: "ACTIVE" }, select: { id: true } }),
  ]);
  return Boolean(owner || user || staff);
}

async function notifyReviewers(blog: any, actor: { userId?: string | null }, title: string, message: string) {
  try {
    await NotificationService.publishEvent({
      eventType: "BLOG_REVIEW_REQUESTED",
      severity: "INFO",
      scope: "STORE",
      companyId: blog.companyId,
      title,
      message,
      actionUrl: await companyAdminUrl(blog.companyId, blog.id),
      resourceType: "blog",
      resourceId: blog.id,
      actorId: actor.userId || undefined,
      recipientPolicy: {
        type: "COMPANY_ADMINS",
        userIds: await findReviewerIds(blog.companyId),
        ...(actor.userId ? { excludeUserIds: [actor.userId] } : {}),
      },
      channels: ["IN_APP", "EMAIL"],
      idempotencyKey: `blog-review:${blog.id}:v${blog.version}:${Date.now()}`,
    });
  } catch (err) {
    console.warn("[BLOG_LIFECYCLE_NOTIFY_WARN]", err);
  }
}

async function companyAdminUrl(companyId: string, blogId: string): Promise<string> {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { slug: true } });
  return `/admin/${company?.slug || companyId}/blogs?openBlogId=${blogId}`;
}

const AUTHOR_MESSAGES: Partial<Record<BlogStatus, string>> = {
  UNDER_REVIEW: "is being reviewed",
  REVISION_REQUESTED: "needs changes",
  APPROVED: "was approved",
  REJECTED: "was not accepted",
  SCHEDULED: "is scheduled",
  PUBLISHED: "is live",
  ARCHIVED: "was archived",
  DRAFT: "was moved back to draft",
};

/** Reviewers hear about submissions. The author and assignee hear about every decision they did not make. */
export async function notifyEditorialStatus(params: {
  blog: any;
  to: BlogStatus;
  actorId?: string | null;
  actorName?: string | null;
  note?: string | null;
}) {
  const { blog, to, actorId, actorName, note } = params;
  try {
    if (to === "SUBMITTED") {
      await notifyReviewers(blog, { userId: actorId }, `Article submitted for review: "${blog.title}"`,
        note || `${actorName || "A contributor"} sent this article for approval.`);
      return;
    }

    const actionUrl = await companyAdminUrl(blog.companyId, blog.id);
    const people = Array.from(new Set([blog.authorId, blog.assignedToId])).filter((id) => id && id !== actorId) as string[];
    if (people.length > 0 && AUTHOR_MESSAGES[to]) {
      await NotificationService.publishEvent({
        eventType: "BLOG_STATUS_CHANGED",
        severity: "INFO",
        scope: "STORE",
        companyId: blog.companyId,
        title: `"${blog.title}" ${AUTHOR_MESSAGES[to]}`,
        message: note || `${actorName || "The editorial team"} updated your article.`,
        actionUrl,
        resourceType: "blog",
        resourceId: blog.id,
        actorId: actorId || undefined,
        recipientPolicy: { type: "SPECIFIC_USERS", userIds: people },
        channels: to === "REVISION_REQUESTED" || to === "REJECTED" || to === "PUBLISHED" ? ["IN_APP", "EMAIL"] : ["IN_APP"],
        idempotencyKey: `blog-status:${blog.id}:${to}:v${blog.version}`,
      });
    }
    if (to === "PUBLISHED") {
      await NotificationService.publishEvent({
        eventType: "BLOG_PUBLISHED",
        severity: "INFO",
        scope: "STORE",
        companyId: blog.companyId,
        title: `Article published: "${blog.title}"`,
        message: `${actorName || "Editorial team"} published "${blog.title}".`,
        actionUrl,
        resourceType: "blog",
        resourceId: blog.id,
        actorId: actorId || undefined,
        recipientPolicy: { type: "COMPANY_ADMINS", excludeUserIds: [...people, ...(actorId ? [actorId] : [])] },
        channels: ["IN_APP"],
        idempotencyKey: `blog-published:${blog.id}:v${blog.version}`,
      });
    }
  } catch (err) {
    console.warn("[BLOG_LIFECYCLE_NOTIFY_WARN]", err);
  }
}

/** Tells someone they have been given an article to work on. */
export async function notifyAssignment(blog: any, access: EditorialAccess) {
  if (!blog.assignedToId || blog.assignedToId === access.userId) return;
  try {
    await NotificationService.publishEvent({
      eventType: "BLOG_STATUS_CHANGED",
      severity: "INFO",
      scope: "STORE",
      companyId: blog.companyId,
      title: `You were assigned "${blog.title}"`,
      message: blog.editorialBrief || `${access.userName || "An editor"} assigned this article to you.`,
      actionUrl: await companyAdminUrl(blog.companyId, blog.id),
      resourceType: "blog",
      resourceId: blog.id,
      actorId: access.userId,
      recipientPolicy: { type: "SPECIFIC_USERS", userIds: [blog.assignedToId] },
      channels: ["IN_APP", "EMAIL"],
      idempotencyKey: `blog-assigned:${blog.id}:${blog.assignedToId}:v${blog.version}`,
    });
  } catch (err) {
    console.warn("[BLOG_LIFECYCLE_NOTIFY_WARN]", err);
  }
}

export interface TransitionParams {
  access: EditorialAccess;
  blogId: string;
  targetStatus: BlogStatus;
  note?: string | null;
  scheduledAt?: Date | string | null;
  timezone?: string | null;
}

export async function transitionBlogStatus(params: TransitionParams) {
  const { access, blogId, targetStatus, scheduledAt, timezone } = params;
  const { companyId, userId: actorId, userName: actorName, role: actorRole } = access;
  const note = params.note?.trim().slice(0, 2000) || null;

  const blog = await prisma.blog.findFirst({
    where: { id: blogId, companyId, isDeleted: false },
  });
  if (!blog) throw new EditorialError("Article not found", 404);

  // Idempotency: if already in target status (e.g. duplicate publish click), return safely
  if (blog.status === targetStatus) {
    return { blog, transitioned: false, idempotent: true };
  }
  if (!(VALID_TRANSITIONS[blog.status] || []).includes(targetStatus)) {
    throw new EditorialError(`An article cannot go from ${blog.status} to ${targetStatus}`);
  }
  if (!mayMoveTo(access, blog, targetStatus)) {
    throw new EditorialError(`You cannot move this article to ${targetStatus}`, 403);
  }
  if (targetStatus === "REVISION_REQUESTED" && !note) {
    throw new EditorialError("Tell the author what to change");
  }

    const now = new Date();
    const updateData: any = {
      status: targetStatus,
      version: { increment: 1 },
    };

    if (targetStatus === "APPROVED") {
      updateData.approvedById = actorId || null;
      updateData.approvedAt = now;
    }

    if (targetStatus === "SCHEDULED") {
      const schedDate = scheduledAt ? new Date(scheduledAt) : blog.scheduledAt;
      if (!schedDate || isNaN(schedDate.getTime())) {
        throw new EditorialError("Choose a date and time to publish");
      }
      updateData.scheduledAt = schedDate;
      if (timezone) updateData.timezone = timezone;
      updateData.published = false;
    }

    if (targetStatus === "PUBLISHED") {
      updateData.published = true;
      updateData.publishedAt = blog.publishedAt || now;
      updateData.publishDate = blog.publishDate || now;
    }

    if (!LIVE_STATUSES.includes(targetStatus)) {
      updateData.published = false;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.blog.update({
        where: { id: blog.id },
        data: updateData,
      });

      await tx.blogRevision.create({
        data: {
          blogId: blog.id,
          companyId,
          version: saved.version,
          title: saved.title,
          content: saved.content,
          excerpt: saved.excerpt,
          blocks: saved.blocks ?? undefined,
          status: saved.status,
          changeSummary: note || `Status transitioned: ${blog.status} -> ${targetStatus}`,
          authorId: actorId || null,
          authorName: actorName || null,
          isAutosave: false,
        },
      });

      if (note && (["REVISION_REQUESTED", "REJECTED", "APPROVED", "SUBMITTED", "DRAFT"].includes(targetStatus))) {
        await tx.blogEditorialComment.create({
          data: {
            blogId: blog.id,
            companyId,
            authorId: actorId || null,
            authorName: actorName || "Editor",
            content: note,
            type:
              targetStatus === "REVISION_REQUESTED"
                ? "REVISION_REQUEST"
                : targetStatus === "REJECTED"
                  ? "REJECTION"
                  : targetStatus === "APPROVED"
                    ? "APPROVAL"
                    : "COMMENT",
          },
        });
      }

      await tx.blogAuditLog.create({
        data: {
          blogId: blog.id,
          companyId,
          actorId: actorId || null,
          actorName: actorName || null,
          actorRole: actorRole || null,
          action: targetStatus === "PUBLISHED" ? "PUBLISHED" : targetStatus === "SCHEDULED" ? "SCHEDULED" : "TRANSITION",
          fromStatus: blog.status,
          toStatus: targetStatus,
          details: note ? { note } : undefined,
        },
      });

      return saved;
    });

    void notifyEditorialStatus({ blog: updated, to: targetStatus, actorId, actorName, note });

    return { blog: updated, transitioned: true, idempotent: false };
  }

  /**
   * Idempotent scheduled publication & expiration runner.
   * Safe to invoke from cron/worker or on-demand API without creating duplicates.
   */
  export async function executeScheduledPublications(companyId?: string) {
    const now = new Date();
    const dueBlogs = await prisma.blog.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        status: "SCHEDULED",
        isDeleted: false,
        scheduledAt: { lte: now },
      },
      take: 50,
    });

    const publishedIds: string[] = [];
    const errors: Array<{ blogId: string; error: string }> = [];

    for (const blog of dueBlogs) {
      try {
        // Atomic conditional update prevents duplicate publication under concurrent workers
        const res = await prisma.blog.updateMany({
          where: { id: blog.id, status: "SCHEDULED" },
          data: {
            status: "PUBLISHED",
            published: true,
            publishedAt: blog.publishedAt || now,
            publishDate: blog.publishDate || now,
          },
        });

        if (res.count > 0) {
          publishedIds.push(blog.id);
          await prisma.blogAuditLog.create({
            data: {
              blogId: blog.id,
              companyId: blog.companyId,
              action: "PUBLISHED",
              fromStatus: "SCHEDULED",
              toStatus: "PUBLISHED",
              details: { automated: true, scheduledAt: blog.scheduledAt },
            },
          });
          await NotificationService.publishEvent({
            eventType: "BLOG_PUBLISHED",
            severity: "INFO",
            scope: "STORE",
            companyId: blog.companyId,
            title: `Scheduled article published: "${blog.title}"`,
            message: `"${blog.title}" was automatically published on schedule.`,
            resourceType: "blog",
            resourceId: blog.id,
            actionUrl: await companyAdminUrl(blog.companyId, blog.id),
            recipientPolicy: {
              type: "COMPANY_ADMINS",
              userIds: [blog.authorId, blog.assignedToId].filter((id): id is string => Boolean(id)),
            },
            channels: ["IN_APP", "EMAIL"],
            idempotencyKey: `blog-scheduled-pub:${blog.id}:${blog.scheduledAt?.getTime()}`,
          });
        }
      } catch (err: any) {
        errors.push({ blogId: blog.id, error: err?.message || "Unknown error" });
      }
    }

    // Archive expired articles
    const expiredFilter = {
      ...(companyId ? { companyId } : {}),
      status: { in: LIVE_STATUSES },
      isDeleted: false,
      expiresAt: { lte: now },
    };
    const expiredCompanyRows = await prisma.blog
      .findMany({
        where: expiredFilter,
        select: { companyId: true },
        take: 100,
      })
      .catch(() => []);

    const expiredRes = await prisma.blog.updateMany({
      where: expiredFilter,
      data: {
        status: "ARCHIVED",
        published: false,
      },
    });

    const affectedCompanies = new Set<string>();
    for (const b of dueBlogs) {
      if (publishedIds.includes(b.id)) affectedCompanies.add(b.companyId);
    }
    for (const row of expiredCompanyRows) {
      affectedCompanies.add(row.companyId);
    }
    await Promise.all(Array.from(affectedCompanies).map((cid) => invalidateBlogCaches(cid)));

    return {
      publishedCount: publishedIds.length,
      publishedIds,
      expiredArchivedCount: expiredRes.count,
      errors,
    };
  }

