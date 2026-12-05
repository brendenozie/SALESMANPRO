"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALID_TRANSITIONS = void 0;
exports.transitionBlogStatus = transitionBlogStatus;
exports.executeScheduledPublications = executeScheduledPublications;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const notificationService_1 = require("@/lib/notifications/notificationService");
const permissions_1 = require("./permissions");
const contentService_1 = require("./contentService");
exports.VALID_TRANSITIONS = {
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
const TRANSITION_REQUIRED_PERMISSION = {
    SUBMITTED: "SUBMIT_REVIEW",
    UNDER_REVIEW: "REVIEW_SUBMISSION",
    REVISION_REQUESTED: "REQUEST_REVISION",
    APPROVED: "APPROVE_ARTICLE",
    REJECTED: "REVIEW_SUBMISSION",
    SCHEDULED: "SCHEDULE_ARTICLE",
    PUBLISHED: "PUBLISH_ARTICLE",
    ARCHIVED: "ARCHIVE_ARTICLE",
};
async function transitionBlogStatus(params) {
    const { blogId, companyId, targetStatus, actorId, actorName, actorRole, note, scheduledAt, timezone, } = params;
    const blog = await prismadb_1.default.blog.findFirst({
        where: { id: blogId, companyId, isDeleted: false },
    });
    if (!blog) {
        throw new Error("Article not found in tenant scope");
    }
    // Idempotency: if already in target status (e.g. duplicate publish click), return safely
    if (blog.status === targetStatus) {
        return { blog, transitioned: false, idempotent: true };
    }
    const allowedTargets = exports.VALID_TRANSITIONS[blog.status] || [];
    if (!allowedTargets.includes(targetStatus)) {
        throw new Error(`Invalid status transition from ${blog.status} to ${targetStatus}`);
    }
    const requiredPerm = TRANSITION_REQUIRED_PERMISSION[targetStatus];
    if (requiredPerm && (!actorRole || !(0, permissions_1.hasEditorialPermission)(actorRole, requiredPerm))) {
        throw new Error(`Forbidden: role ${actorRole || "NONE"} cannot transition article to ${targetStatus}`);
    }
    const now = new Date();
    const updateData = {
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
            throw new Error("Valid scheduledAt timestamp is required for SCHEDULED status");
        }
        updateData.scheduledAt = schedDate;
        if (timezone)
            updateData.timezone = timezone;
        updateData.published = false;
    }
    if (targetStatus === "PUBLISHED") {
        updateData.published = true;
        updateData.publishedAt = blog.publishedAt || now;
        updateData.publishDate = blog.publishDate || now;
    }
    if (targetStatus === "DRAFT" || targetStatus === "ARCHIVED" || targetStatus === "REJECTED") {
        updateData.published = false;
    }
    const updated = await prismadb_1.default.$transaction(async (tx) => {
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
        if (note && (targetStatus === "REVISION_REQUESTED" || targetStatus === "REJECTED" || targetStatus === "APPROVED")) {
            await tx.blogEditorialComment.create({
                data: {
                    blogId: blog.id,
                    companyId,
                    authorId: actorId || null,
                    authorName: actorName || "Editor",
                    content: note,
                    type: targetStatus === "REVISION_REQUESTED"
                        ? "REVISION_REQUEST"
                        : targetStatus === "REJECTED"
                            ? "REJECTION"
                            : "APPROVAL",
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
    // Emit unified notifications for editorial reviews and publications
    void (async () => {
        try {
            if (targetStatus === "SUBMITTED" || targetStatus === "REVISION_REQUESTED") {
                await notificationService_1.NotificationService.publishEvent({
                    eventType: "BLOG_REVIEW_REQUESTED",
                    severity: "INFO",
                    scope: "STORE",
                    companyId,
                    title: targetStatus === "SUBMITTED"
                        ? `Article submitted for review: "${updated.title}"`
                        : `Revision requested: "${updated.title}"`,
                    message: note || `Status moved to ${targetStatus}.`,
                    resourceType: "blog",
                    resourceId: updated.id,
                    actorId: actorId || undefined,
                    recipientPolicy: targetStatus === "REVISION_REQUESTED" && updated.authorId
                        ? { type: "SPECIFIC_USERS", userIds: [updated.authorId] }
                        : { type: "COMPANY_ADMINS", ...(actorId ? { excludeUserIds: [actorId] } : {}) },
                    channels: ["IN_APP", "EMAIL"],
                    idempotencyKey: `blog-review:${updated.id}:v${updated.version}`,
                });
            }
            else if (targetStatus === "PUBLISHED") {
                await notificationService_1.NotificationService.publishEvent({
                    eventType: "BLOG_PUBLISHED",
                    severity: "INFO",
                    scope: "STORE",
                    companyId,
                    title: `Article published: "${updated.title}"`,
                    message: `${actorName || "Editorial team"} published "${updated.title}".`,
                    resourceType: "blog",
                    resourceId: updated.id,
                    actorId: actorId || undefined,
                    recipientPolicy: { type: "COMPANY_ADMINS" },
                    channels: ["IN_APP"],
                    idempotencyKey: `blog-published:${updated.id}:v${updated.version}`,
                });
            }
        }
        catch (notifyErr) {
            console.warn("[BLOG_LIFECYCLE_NOTIFY_WARN]", notifyErr);
        }
    })();
    return { blog: updated, transitioned: true, idempotent: false };
}
/**
 * Idempotent scheduled publication & expiration runner.
 * Safe to invoke from cron/worker or on-demand API without creating duplicates.
 */
async function executeScheduledPublications(companyId) {
    const now = new Date();
    const dueBlogs = await prismadb_1.default.blog.findMany({
        where: {
            ...(companyId ? { companyId } : {}),
            status: "SCHEDULED",
            isDeleted: false,
            scheduledAt: { lte: now },
        },
        take: 50,
    });
    const publishedIds = [];
    const errors = [];
    for (const blog of dueBlogs) {
        try {
            // Atomic conditional update prevents duplicate publication under concurrent workers
            const res = await prismadb_1.default.blog.updateMany({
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
                await prismadb_1.default.blogAuditLog.create({
                    data: {
                        blogId: blog.id,
                        companyId: blog.companyId,
                        action: "PUBLISHED",
                        fromStatus: "SCHEDULED",
                        toStatus: "PUBLISHED",
                        details: { automated: true, scheduledAt: blog.scheduledAt },
                    },
                });
                await notificationService_1.NotificationService.publishEvent({
                    eventType: "BLOG_PUBLISHED",
                    severity: "INFO",
                    scope: "STORE",
                    companyId: blog.companyId,
                    title: `Scheduled article published: "${blog.title}"`,
                    message: `"${blog.title}" was automatically published on schedule.`,
                    resourceType: "blog",
                    resourceId: blog.id,
                    recipientPolicy: { type: "COMPANY_ADMINS" },
                    channels: ["IN_APP", "EMAIL"],
                    idempotencyKey: `blog-scheduled-pub:${blog.id}`,
                });
            }
        }
        catch (err) {
            errors.push({ blogId: blog.id, error: err?.message || "Unknown error" });
        }
    }
    // Archive expired articles
    const expiredFilter = {
        ...(companyId ? { companyId } : {}),
        status: "PUBLISHED",
        isDeleted: false,
        expiresAt: { lte: now },
    };
    const expiredCompanyRows = await prismadb_1.default.blog
        .findMany({
        where: expiredFilter,
        select: { companyId: true },
        take: 100,
    })
        .catch(() => []);
    const expiredRes = await prismadb_1.default.blog.updateMany({
        where: expiredFilter,
        data: {
            status: "ARCHIVED",
            published: false,
        },
    });
    const affectedCompanies = new Set();
    for (const b of dueBlogs) {
        if (publishedIds.includes(b.id))
            affectedCompanies.add(b.companyId);
    }
    for (const row of expiredCompanyRows) {
        affectedCompanies.add(row.companyId);
    }
    await Promise.all(Array.from(affectedCompanies).map((cid) => (0, contentService_1.invalidateBlogCaches)(cid)));
    return {
        publishedCount: publishedIds.length,
        publishedIds,
        expiredArchivedCount: expiredRes.count,
        errors,
    };
}
