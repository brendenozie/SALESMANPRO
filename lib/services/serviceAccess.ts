/**
 * lib/services/serviceAccess.ts
 *
 * Who may see and change bookings and job cards. Permissions come from lib/rbac; this file only adds
 * the rule that staff limited to their own records see the work assigned to them.
 */
import type { NextRequest } from "next/server";
import { hasAnyPermission, resolveAuthorizationContext, type AuthorizationContext, type PermissionId } from "@/lib/rbac";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { verifyAuth } from "@/lib/verifyAuth";

export const SERVICE_VIEW: PermissionId[] = ["services.view", "services.manage"];
export const SERVICE_MANAGE: PermissionId[] = ["services.manage"];
/** Taking money for a booking, beyond doing the work. */
export const SERVICE_PAYMENTS: PermissionId[] = ["pos.create_sale", "finance.transactions", "orders.process"];

/** What a technician may do to their own booking. Anything else needs a manager or front desk. */
export const OWN_BOOKING_STATUSES = new Set(["CHECKED_IN", "IN_PROGRESS", "COMPLETED", "NO_SHOW"]);

export function isOwnRecordsOnly(ctx?: AuthorizationContext | null): boolean {
  return Boolean(ctx && !ctx.isSuperAdmin && !ctx.isCompanyOwner && ctx.accessScope === "OWN_RECORDS");
}

/** Filter to add to a booking query. Empty for people who may see the whole business. */
export function bookingScope(ctx?: AuthorizationContext | null): Record<string, any> {
  if (!isOwnRecordsOnly(ctx)) return {};
  const id = ctx!.staffProfileId;
  // No staff profile means nothing can be assigned to them.
  return id ? { AND: [{ OR: [{ assignedStaffId: id }, { crewStaffIds: { has: id } }] }] } : { id: { in: [] } };
}

/** The same for job cards, which are also visible through the booking they belong to. */
export function jobCardScope(ctx?: AuthorizationContext | null): Record<string, any> {
  if (!isOwnRecordsOnly(ctx)) return {};
  const id = ctx!.staffProfileId;
  return id
    ? { AND: [{ OR: [{ assignedStaffId: id }, { booking: { is: { crewStaffIds: { has: id } } } }] }] }
    : { id: { in: [] } };
}

/**
 * For routes guests may also call: the caller's staff access to this company, or null when they are a
 * guest, a customer, or staff of another business.
 */
export async function resolveServiceStaff(
  req: Request | NextRequest,
  companyId: string,
  permissions: PermissionId[] = SERVICE_MANAGE
): Promise<{ userId: string; role: string; auth: AuthorizationContext } | null> {
  const { user } = await verifyAuth(req).catch(() => ({ user: undefined }) as any);
  if (!user?.id) return null;
  const scope = await resolveAuthorizedCompany(user, companyId);
  if (!scope.authorized || scope.companyId !== companyId) return null;
  const auth = await resolveAuthorizationContext(user as any, companyId);
  if (!auth.authorized || !hasAnyPermission(auth, permissions)) return null;
  return { userId: user.id, role: auth.userRole, auth };
}
