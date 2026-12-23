/**
 * lib/blog/permissions.ts
 *
 * Granular Editorial & Content Publishing Role-Based Access Control (RBAC).
 * Enforces strict separation between Writers, Contributors, Editors,
 * Editorial Managers, Social Managers, Moderators, Analysts, and Admins.
 */

export type EditorialAction =
  | "CREATE_CONTENT"
  | "EDIT_OWN"
  | "EDIT_ASSIGNED"
  | "EDIT_ANY"
  | "SUBMIT_REVIEW"
  | "REVIEW_SUBMISSION"
  | "REQUEST_REVISION"
  | "APPROVE_ARTICLE"
  | "PUBLISH_ARTICLE"
  | "SCHEDULE_ARTICLE"
  | "ARCHIVE_ARTICLE"
  | "DELETE_OWN"
  | "DELETE_ANY"
  | "MANAGE_MEDIA"
  | "MODERATE_COMMENTS"
  | "MANAGE_SUBSCRIBERS"
  | "PUBLISH_SOCIAL"
  | "VIEW_ANALYTICS"
  | "MANAGE_SETTINGS"
  | "USE_AI_ASSIST";

export const EDITORIAL_ACTIONS: EditorialAction[] = [
  "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY", "SUBMIT_REVIEW", "REVIEW_SUBMISSION",
  "REQUEST_REVISION", "APPROVE_ARTICLE", "PUBLISH_ARTICLE", "SCHEDULE_ARTICLE", "ARCHIVE_ARTICLE",
  "DELETE_OWN", "DELETE_ANY", "MANAGE_MEDIA", "MODERATE_COMMENTS", "MANAGE_SUBSCRIBERS",
  "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "MANAGE_SETTINGS", "USE_AI_ASSIST",
];

export type EditorialRole =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "EDITORIAL_MANAGER"
  | "EDITOR"
  | "WRITER"
  | "CONTRIBUTOR"
  | "SOCIAL_MANAGER"
  | "MODERATOR"
  | "ANALYST"
  | "STAFF"
  | "STAFF_MEMBER"
  | "USER"
  | "CONSUMER";

const ROLE_PERMISSIONS: Record<string, Set<EditorialAction>> = {
  SUPER_ADMIN: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
    "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
    "APPROVE_ARTICLE", "PUBLISH_ARTICLE", "SCHEDULE_ARTICLE", "ARCHIVE_ARTICLE",
    "DELETE_OWN", "DELETE_ANY", "MANAGE_MEDIA", "MODERATE_COMMENTS",
    "MANAGE_SUBSCRIBERS", "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "MANAGE_SETTINGS", "USE_AI_ASSIST",
  ]),
  ADMIN: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
    "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
    "APPROVE_ARTICLE", "PUBLISH_ARTICLE", "SCHEDULE_ARTICLE", "ARCHIVE_ARTICLE",
    "DELETE_OWN", "DELETE_ANY", "MANAGE_MEDIA", "MODERATE_COMMENTS",
    "MANAGE_SUBSCRIBERS", "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "MANAGE_SETTINGS", "USE_AI_ASSIST",
  ]),
  EDITORIAL_MANAGER: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
    "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
    "APPROVE_ARTICLE", "PUBLISH_ARTICLE", "SCHEDULE_ARTICLE", "ARCHIVE_ARTICLE",
    "DELETE_OWN", "DELETE_ANY", "MANAGE_MEDIA", "MODERATE_COMMENTS",
    "MANAGE_SUBSCRIBERS", "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "USE_AI_ASSIST",
  ]),
  EDITOR: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "EDIT_ANY",
    "SUBMIT_REVIEW", "REVIEW_SUBMISSION", "REQUEST_REVISION",
    "APPROVE_ARTICLE", "SCHEDULE_ARTICLE", "MANAGE_MEDIA",
    "MODERATE_COMMENTS", "VIEW_ANALYTICS", "USE_AI_ASSIST",
  ]),
  WRITER: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED",
    "SUBMIT_REVIEW", "DELETE_OWN", "MANAGE_MEDIA", "USE_AI_ASSIST",
  ]),
  CONTRIBUTOR: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "SUBMIT_REVIEW", "USE_AI_ASSIST",
  ]),
  SOCIAL_MANAGER: new Set<EditorialAction>([
    "PUBLISH_SOCIAL", "VIEW_ANALYTICS", "USE_AI_ASSIST",
  ]),
  MODERATOR: new Set<EditorialAction>([
    "MODERATE_COMMENTS",
  ]),
  ANALYST: new Set<EditorialAction>([
    "VIEW_ANALYTICS",
  ]),
  STAFF: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "SUBMIT_REVIEW", "MANAGE_MEDIA", "USE_AI_ASSIST",
  ]),
  STAFF_MEMBER: new Set<EditorialAction>([
    "CREATE_CONTENT", "EDIT_OWN", "EDIT_ASSIGNED", "SUBMIT_REVIEW", "MANAGE_MEDIA", "USE_AI_ASSIST",
  ]),
};

export function normalizeEditorialRole(role?: string | null): string {
  return (role || "USER").trim().toUpperCase();
}

/** Accounts whose own role already names an editorial job. */
const EDITORIAL_ROLES = new Set([
  "EDITORIAL_MANAGER", "EDITOR", "WRITER", "CONTRIBUTOR", "SOCIAL_MANAGER", "MODERATOR", "ANALYST",
]);

/**
 * Maps a person's live RBAC context in one company to a row of the table above.
 * A staff Role decides first, so an "Editor-in-Chief" can publish and a cashier cannot write.
 */
export function resolveEditorialRole(ctx: {
  authorized: boolean;
  isSuperAdmin: boolean;
  isCompanyOwner: boolean;
  userRole: string;
  roleId: string | null;
  permissionSet: Set<string>;
}): string {
  if (!ctx.authorized) return "NONE";
  if (ctx.isSuperAdmin || ctx.isCompanyOwner) return "ADMIN";

  const role = normalizeEditorialRole(ctx.userRole);
  const publishes = ctx.permissionSet.has("cms.publish");
  if (!publishes && !ctx.permissionSet.has("cms.view")) return "NONE";
  if (role === "ADMIN" && !ctx.roleId) return "ADMIN";
  // Without a staff Role, cms.publish may only come from the shared legacy template for editorial accounts.
  if (EDITORIAL_ROLES.has(role) && !(ctx.roleId && publishes)) return role;
  return publishes ? "EDITORIAL_MANAGER" : "STAFF";
}

export function hasEditorialPermission(
  role: string | null | undefined,
  action: EditorialAction
): boolean {
  const normalized = normalizeEditorialRole(role);
  const perms = ROLE_PERMISSIONS[normalized];
  if (!perms) return false;
  return perms.has(action);
}

export function canMutateArticle(params: {
  role?: string | null;
  userId?: string | null;
  articleAuthorId?: string | null;
  articleAssignedToId?: string | null;
}): boolean {
  const { role, userId, articleAuthorId, articleAssignedToId } = params;
  if (hasEditorialPermission(role, "EDIT_ANY")) return true;
  if (!userId) return false;
  if (hasEditorialPermission(role, "EDIT_OWN") && articleAuthorId === userId) return true;
  if (hasEditorialPermission(role, "EDIT_ASSIGNED") && articleAssignedToId === userId) return true;
  return false;
}

export function canDeleteArticle(params: {
  role?: string | null;
  userId?: string | null;
  articleAuthorId?: string | null;
}): boolean {
  const { role, userId, articleAuthorId } = params;
  if (hasEditorialPermission(role, "DELETE_ANY")) return true;
  if (!userId) return false;
  return hasEditorialPermission(role, "DELETE_OWN") && articleAuthorId === userId;
}

