/**
 * lib/rbac/delegation.ts
 *
 * What one staff member may do to another. Holding `staff.edit` or `roles.manage` must not be a way to gain
 * more rights than you were given, so nobody can hand out a permission they do not hold, take over the
 * account of someone who holds more, or change their own access and pay. Owners, SUPER_ADMIN and company
 * admins hold every permission and are not limited, except that only the owner manages the owner's account.
 */
import prisma from "@/server/db/prismadb";
import { normalizeRole } from "@/lib/auth/authorization";
import type { AuthorizationContext } from "./authorize";
import { ALL_PERMISSION_IDS, PERMISSION_DEFINITIONS, PermissionId, normalizePermissions } from "./permissions";
import { getFallbackPermissionsForLegacyStaff } from "./roleTemplates";

type Actor = AuthorizationContext | null | undefined;

export interface StaffAccess {
  userRole?: string | null;
  isOwner?: boolean;
  /** Permissions of the assigned role, or null when none is assigned. */
  rolePermissions?: unknown;
  permissions?: unknown;
  grantedPermissions?: unknown;
  revokedPermissions?: string[] | null;
  posRole?: string | null;
  posPermissions?: string[] | null;
  jobTitle?: string | null;
}

/** The rights an account ends up with, by the rules in `resolveAuthorizationContext`, suspended or not. */
export function permissionsFrom(access: StaffAccess): PermissionId[] {
  const role = normalizeRole(access.userRole);
  if (access.isOwner || role === "SUPER_ADMIN") return [...ALL_PERMISSION_IDS];
  const hasRole = access.rolePermissions !== null && access.rolePermissions !== undefined;
  if (role === "ADMIN") return hasRole ? normalizePermissions(access.rolePermissions as any) : [...ALL_PERMISSION_IDS];
  const held = new Set<PermissionId>([
    ...(hasRole ? normalizePermissions(access.rolePermissions as any) : getFallbackPermissionsForLegacyStaff(access)),
    ...normalizePermissions(access.permissions as any),
    ...normalizePermissions(access.grantedPermissions as any),
  ]);
  for (const id of access.revokedPermissions || []) held.delete(id as PermissionId);
  return [...held];
}

export function holdsEverything(actor: Actor): boolean {
  if (!actor?.authorized) return false;
  return actor.isSuperAdmin || actor.isCompanyOwner || ALL_PERMISSION_IDS.every((id) => actor.permissionSet.has(id));
}

/** Why the actor may not hand out these permissions, or null when they hold them all. */
export function grantProblem(actor: Actor, permissions: string[], already: string[] = []): string | null {
  if (holdsEverything(actor)) return null;
  const missing = permissions.filter((id) => !already.includes(id) && !actor?.permissionSet.has(id));
  if (missing.length === 0) return null;
  const labels = missing.slice(0, 3).map((id) => PERMISSION_DEFINITIONS.find((d) => d.id === id)?.label || id);
  return `You can only give access that you have yourself. Not allowed: ${labels.join(", ")}${missing.length > 3 ? " and more" : ""}`;
}

/** A store-limited member cannot give someone wider store access than their own. */
export function scopeProblem(actor: Actor, accessScope?: string | null, locationIds?: string[] | null): string | null {
  if (holdsEverything(actor) || actor?.accessScope === "COMPANY") return null;
  if (accessScope && accessScope !== "OWN_RECORDS" && accessScope !== actor?.accessScope) {
    return "You can only give store access that you have yourself";
  }
  const outside = (locationIds || []).some((id) => !actor?.assignedLocationIds.includes(id));
  return outside ? "You can only assign stores that you are assigned to" : null;
}

export async function loadStaffAccess(companyId: string, userId: string): Promise<StaffAccess | null> {
  const [user, company] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        staffProfile: { include: { role: { select: { permissions: true, isActive: true } } } },
        userRoles: { select: { role: { select: { companyId: true, permissions: true, isActive: true } } } },
      },
    }),
    prisma.company.findUnique({ where: { id: companyId }, select: { userId: true } }),
  ]);
  if (!user) return null;
  const profile: any = user.staffProfile?.companyId === companyId ? user.staffProfile : null;
  const extra = user.userRoles.map((r) => r.role).filter((r) => r && r.companyId === companyId && r.isActive !== false);
  const main = profile?.role && profile.role.isActive !== false ? [profile.role] : [];
  // Company admins take their rights from the assigned role alone.
  const roles = normalizeRole(user.role) === "ADMIN" ? main : [...main, ...extra];
  return {
    userRole: user.role,
    isOwner: company?.userId === userId,
    rolePermissions: roles.length ? roles.flatMap((r: any) => normalizePermissions(r.permissions)) : null,
    permissions: profile?.permissions,
    grantedPermissions: profile?.grantedPermissions,
    revokedPermissions: profile?.revokedPermissions,
    posRole: profile?.posRole,
    posPermissions: profile?.posPermissions,
    jobTitle: profile?.jobTitle,
  };
}

/**
 * Why the actor may not act on this person, or null.
 * - `edit`: details such as job title or phone. Refused only for owners and admins.
 * - `status`: suspend, terminate or delete, and pay. Also refused on yourself.
 * - `account`: sign-in email or PIN, which would let the actor sign in as them. Refused for anyone who holds more.
 */
export async function staffActionProblem(
  actor: Actor,
  companyId: string,
  targetUserId: string | null | undefined,
  action: "edit" | "status" | "account",
): Promise<string | null> {
  if (!actor?.authorized) return "Not allowed";
  if (!targetUserId || actor.isSuperAdmin) return null;
  const self = actor.userId === targetUserId;
  if (self) return action === "status" && !holdsEverything(actor) ? "You cannot change your own employment or pay" : null;
  const target = await loadStaffAccess(companyId, targetUserId);
  if (!target) return null;
  if (target.isOwner && action !== "edit") return "Only the owner can change the owner's account";
  if (holdsEverything(actor)) return null;
  if (target.isOwner || ["ADMIN", "SUPER_ADMIN"].includes(normalizeRole(target.userRole))) {
    return "Only an admin can change an admin's account";
  }
  if (action !== "account") return null;
  return grantProblem(actor, permissionsFrom(target)) && "This person has access that you do not have. Ask an admin to change their sign-in";
}
