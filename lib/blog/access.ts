/**
 * lib/blog/access.ts
 *
 * Who may do what with articles, resolved from the central RBAC (lib/rbac) for one company.
 * Server only. The pure action table lives in ./permissions.
 */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { resolveAuthorizationContext } from "@/lib/rbac";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import {
  EditorialAction,
  canDeleteArticle,
  canMutateArticle,
  hasEditorialPermission,
  resolveEditorialRole,
} from "./permissions";

type OwnedArticle = { authorId?: string | null; assignedToId?: string | null };

export interface EditorialAccess {
  userId: string;
  userName: string | null;
  companyId: string;
  /** Row of the editorial table that applies to this person in this company. "NONE" has no rights. */
  role: string;
  can: (action: EditorialAction) => boolean;
  canEdit: (article: OwnedArticle) => boolean;
  canDelete: (article: OwnedArticle) => boolean;
  /** Restricts article reads to what this person may see in the admin. */
  visibleArticles: Prisma.BlogWhereInput;
}

export async function resolveEditorialAccess(user: any, companyId: string): Promise<EditorialAccess> {
  const ctx = await resolveAuthorizationContext(user, companyId);
  const role = resolveEditorialRole(ctx);
  const userId = String(user?.id || user?.sub || "");
  const can = (action: EditorialAction) => hasEditorialPermission(role, action);

  const mine: Prisma.BlogWhereInput[] = [{ authorId: userId }, { assignedToId: userId }];
  const visibleArticles: Prisma.BlogWhereInput = can("EDIT_ANY")
    ? {}
    : ctx.accessScope === "OWN_RECORDS"
      ? { OR: mine }
      : { OR: [...mine, { status: { in: ["PUBLISHED", "UPDATED", "APPROVED"] } }] };

  return {
    userId,
    userName: user?.name || null,
    companyId,
    role,
    can,
    canEdit: (a) =>
      canMutateArticle({ role, userId, articleAuthorId: a.authorId, articleAssignedToId: a.assignedToId }),
    canDelete: (a) => canDeleteArticle({ role, userId, articleAuthorId: a.authorId }),
    visibleArticles,
  };
}

export type BlogAdminResult =
  | { ok: true; company: any; companyId: string; access: EditorialAccess }
  | { ok: false; status: number; error: string };

/** Store lookup, tenant check and editorial access for every `/api/admin/[slug]/blog*` route. */
export async function authorizeBlogAdmin(
  user: any,
  slug: string,
  required?: EditorialAction,
): Promise<BlogAdminResult> {
  // Loaded here because the cron worker imports this module and company-fetcher is Next.js only.
  const { findCompanyCached } = await import("@/lib/company-fetcher");
  const company = await findCompanyCached(slug, "api");
  if (!company) return { ok: false, status: 404, error: "Store not found" };

  const tenant = await resolveAuthorizedCompany(user, company.id);
  if (!tenant.authorized || !tenant.companyId) {
    return { ok: false, status: tenant.status, error: tenant.error || "Forbidden" };
  }

  const access = await resolveEditorialAccess(user, tenant.companyId);
  if (access.role === "NONE" || (required && !access.can(required))) {
    return { ok: false, status: 403, error: "You do not have permission to do this" };
  }
  return { ok: true, company, companyId: tenant.companyId, access };
}

/** Staff who can act on a submission, besides company admins. Used to address review notices. */
export async function findReviewerIds(companyId: string): Promise<string[]> {
  const staff = await prisma.staffProfile.findMany({
    where: { companyId, employmentStatus: "ACTIVE" },
    select: { userId: true, user: { select: { id: true, role: true, companyId: true } } },
    take: 200,
  });
  const reviewers: string[] = [];
  for (const s of staff) {
    if (!s.userId || !s.user) continue;
    const access = await resolveEditorialAccess(s.user, companyId);
    if (access.can("REVIEW_SUBMISSION")) reviewers.push(s.userId);
  }
  return reviewers;
}
