"use strict";
/**
 * lib/blog/permissions.ts
 *
 * Granular Editorial & Content Publishing Role-Based Access Control (RBAC).
 * Enforces strict separation between Writers, Contributors, Editors,
 * Editorial Managers, Social Managers, Moderators, Analysts, and Admins.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.canDeleteArticle = exports.canMutateArticle = exports.hasEditorialPermission = exports.normalizeEditorialRole = void 0;
const ROLE_PERMISSIONS = {
    SUPER_ADMIN: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
        "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
        "APPROVE_ARTICLE", "PUBLISH_ARTICLE", "SCHEDULE_ARTICLE", "ARCHIVE_ARTICLE",
        "DELETE_OWN", "DELETE_ANY", "MANAGE_MEDIA", "MODERATE_COMMENTS",
        "MANAGE_SUBSCRIBERS", "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "MANAGE_SETTINGS", "USE_AI_ASSIST",
    ]),
    ADMIN: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
        "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
        "APPROVE_ARTICLE", "PUBLISH_ARTICLE", "SCHEDULE_ARTICLE", "ARCHIVE_ARTICLE",
        "DELETE_OWN", "DELETE_ANY", "MANAGE_MEDIA", "MODERATE_COMMENTS",
        "MANAGE_SUBSCRIBERS", "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "MANAGE_SETTINGS", "USE_AI_ASSIST",
    ]),
    EDITORIAL_MANAGER: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
        "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
        "APPROVE_ARTICLE", "PUBLISH_ARTICLE", "SCHEDULE_ARTICLE", "ARCHIVE_ARTICLE",
        "DELETE_OWN", "DELETE_ANY", "MANAGE_MEDIA", "MODERATE_COMMENTS",
        "MANAGE_SUBSCRIBERS", "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "USE_AI_ASSIST",
    ]),
    EDITOR: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
        "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
        "APPROVE_ARTICLE", "SCHEDULE_ARTICLE", "MANAGE_MEDIA",
        "MODERATE_COMMENTS", "VIEW_ANALYTICS", "USE_AI_ASSIST",
    ]),
    WRITER: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED",
        "SUBMIT_REVIEW", "DELETE_OWN", "MANAGE_MEDIA", "USE_AI_ASSIST",
    ]),
    CONTRIBUTOR: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "SUBMIT_REVIEW", "USE_AI_ASSIST",
    ]),
    SOCIAL_MANAGER: new Set([
        "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "USE_AI_ASSIST",
    ]),
    MODERATOR: new Set([
        "MODERATE_COMMENTS",
    ]),
    ANALYST: new Set([
        "VIEW_ANALYTICS",
    ]),
    STAFF: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "SUBMIT_REVIEW", "MANAGE_MEDIA", "USE_AI_ASSIST",
    ]),
    STAFF_MEMBER: new Set([
        "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "SUBMIT_REVIEW", "MANAGE_MEDIA", "USE_AI_ASSIST",
    ]),
};
function normalizeEditorialRole(role) {
    return (role || "USER").trim().toUpperCase();
}
exports.normalizeEditorialRole = normalizeEditorialRole;
function hasEditorialPermission(role, action) {
    const normalized = normalizeEditorialRole(role);
    const perms = ROLE_PERMISSIONS[normalized];
    if (!perms)
        return false;
    return perms.has(action);
}
exports.hasEditorialPermission = hasEditorialPermission;
function canMutateArticle(params) {
    const { role, userId, articleAuthorId, articleAssignedToId } = params;
    if (hasEditorialPermission(role, "EDIT_ANY"))
        return true;
    if (!userId)
        return false;
    if (hasEditorialPermission(role, "EDIT_OWN") && articleAuthorId === userId)
        return true;
    if (hasEditorialPermission(role, "EDIT_ASSIGNED") && articleAssignedToId === userId)
        return true;
    return false;
}
exports.canMutateArticle = canMutateArticle;
function canDeleteArticle(params) {
    const { role, userId, articleAuthorId } = params;
    if (hasEditorialPermission(role, "DELETE_ANY"))
        return true;
    if (!userId)
        return false;
    return hasEditorialPermission(role, "DELETE_OWN") && articleAuthorId === userId;
}
exports.canDeleteArticle = canDeleteArticle;
