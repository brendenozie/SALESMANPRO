/**
 * lib/rbac/requireStaffOf.ts
 *
 * For routes that only learn the company from a record or cannot use `withApiHandler`. Belonging
 * to a company is not enough: its customers do too, so a permission is always required.
 */
import { resolveAuthorizedCompany, type TenantScopeResult } from "@/lib/auth/tenantScope";
import { hasAnyPermission, resolveAuthorizationContext, type AuthorizationContext } from "@/lib/rbac/authorize";
import type { PermissionId } from "@/lib/rbac/permissions";

export type StaffCheck =
  | { ok: true; companyId: string; auth: AuthorizationContext }
  | { ok: false; status: number; error: string };

export async function requireStaffOf(
  user: any,
  companyId: string | null | undefined,
  permissions: PermissionId[],
): Promise<StaffCheck> {
  const scope = await resolveAuthorizedCompany(user, companyId);
  if (!scope.authorized || !scope.companyId) {
    return { ok: false, status: scope.status || 403, error: scope.error || "Forbidden" };
  }
  const auth = await resolveAuthorizationContext(user, scope.companyId);
  if (!hasAnyPermission(auth, permissions)) {
    return { ok: false, status: 403, error: `Forbidden: Missing required permission (${permissions.join(" or ")})` };
  }
  return { ok: true, companyId: scope.companyId, auth };
}

/**
 * `resolveAuthorizedCompany` for routes that act for a store. It also accepts the store's customers,
 * students and patients, because they are linked to it; this refuses them. Pass the permissions the route
 * needs, unless it checks them per record.
 */
export async function resolveStaffCompany(
  userOrContext: any,
  companyId?: string | null,
  permissions?: PermissionId[],
): Promise<TenantScopeResult> {
  const scope = await resolveAuthorizedCompany(userOrContext, companyId);
  if (!scope.authorized || !scope.companyId) return scope;
  const auth = await resolveAuthorizationContext(userOrContext?.user || userOrContext, scope.companyId);
  if (!auth.authorized || auth.isCustomer) {
    return { authorized: false, status: auth.authorized ? 403 : auth.httpStatus, error: auth.reason || "Forbidden: This is for the people who run the store" };
  }
  if (permissions && !hasAnyPermission(auth, permissions)) {
    return { authorized: false, status: 403, error: `Forbidden: Missing required permission (${permissions.join(" or ")})` };
  }
  return scope;
}
