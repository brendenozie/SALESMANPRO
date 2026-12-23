/**
 * lib/rbac/authorize.ts
 *
 * Single authoritative RBAC & tenant/store authorization engine for SalesmanPro.
 * Consulted by API handlers (withApiHandler), Server Components/Layouts,
 * route-access evaluator, and Desktop/Android auth/sync endpoints.
 */

import prisma from "@/server/db/prismadb";
import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { normalizeRole } from "@/lib/auth/authorization";
import {
  ALL_PERMISSION_IDS,
  PERMISSION_DEFINITIONS,
  PERMISSION_MODULES,
  PermissionId,
  PermissionModuleId,
  normalizePermissions,
} from "./permissions";
import {
  StaffAccessScopeValue,
  getFallbackPermissionsForLegacyStaff,
} from "./roleTemplates";
import {
  getRecommendedStaffLandingPath,
  matchAdminRoutePolicy,
} from "./routePolicies";
import { isUnset } from "@/lib/isUnset";
import { CUSTOMER_ROLES } from "@/lib/auth/authorization";

export interface AuthPrincipalInput {
  id?: string | null;
  sub?: string | null;
  role?: string | null;
  companyId?: string | null;
  isActive?: boolean | null;
  status?: string | null;
  emailVerified?: boolean | null;
  authVersion?: number | null;
}

export interface AuthorizationContext {
  authorized: boolean;
  reason?: string;
  httpStatus: 200 | 401 | 403 | 404;
  userId: string;
  userRole: string;
  companyId: string | null;
  isSuperAdmin: boolean;
  isCompanyOwner: boolean;
  isStaff: boolean;
  /** Linked to the company as a customer, student or patient, with no role there. */
  isCustomer: boolean;
  staffProfileId: string | null;
  roleId: string | null;
  roleName: string | null;
  accessScope: StaffAccessScopeValue;
  assignedLocationIds: string[];
  permissions: PermissionId[];
  permissionSet: Set<string>;
  employmentStatus: string | null;
  authVersion: number;
}

const LOCAL_CACHE = new Map<string, { expiresAt: number; value: Omit<AuthorizationContext, "permissionSet"> }>();
const CACHE_TTL_MS = 30_000;
const CACHE_TTL_SEC = 30;

function cacheKey(userId: string, companyId: string | null): string {
  return `rbac:ctx:${userId}:${companyId || "default"}`;
}

export async function invalidateUserAuthCache(userId: string, companyId?: string | null): Promise<void> {
  for (const key of Array.from(LOCAL_CACHE.keys())) {
    if (key.startsWith(`rbac:ctx:${userId}:`)) {
      LOCAL_CACHE.delete(key);
    }
  }
  try {
    await cacheDel(`rbac:ctx:${userId}:*`);
    if (companyId) {
      await cacheDel(cacheKey(userId, companyId));
    }
  } catch {
    // Cache invalidation is best-effort; local cache already cleared
  }
}

function hydrateContext(raw: Omit<AuthorizationContext, "permissionSet">): AuthorizationContext {
  return {
    ...raw,
    permissionSet: new Set<string>(raw.permissions),
  };
}

function deny(
  httpStatus: 401 | 403 | 404,
  reason: string,
  userId = "",
  userRole = "USER",
  companyId: string | null = null,
): AuthorizationContext {
  return {
    authorized: false,
    reason,
    httpStatus,
    userId,
    userRole,
    companyId,
    isSuperAdmin: false,
    isCompanyOwner: false,
    isStaff: false,
    isCustomer: false,
    staffProfileId: null,
    roleId: null,
    roleName: null,
    accessScope: "OWN_RECORDS",
    assignedLocationIds: [],
    permissions: [],
    permissionSet: new Set<string>(),
    employmentStatus: null,
    authVersion: 0,
  };
}

/**
 * Resolves the live, authoritative AuthorizationContext for a user + optional target companyId.
 * Always verifies DB account status, authVersion (for instant revocation), and active staff status.
 */
export async function resolveAuthorizationContext(
  principal: AuthPrincipalInput | null | undefined,
  requestedCompanyId?: string | null,
  options?: { bypassCache?: boolean },
): Promise<AuthorizationContext> {
  const userId = principal?.id || principal?.sub || "";
  if (!principal || !userId || !isValidObjectId(userId)) {
    return deny(401, "Unauthorized: Valid session required");
  }

  const targetCompanyId =
    requestedCompanyId && isValidObjectId(requestedCompanyId)
      ? requestedCompanyId.trim()
      : principal.companyId && isValidObjectId(principal.companyId)
        ? principal.companyId.trim()
        : null;

  const key = cacheKey(userId, targetCompanyId);
  if (!options?.bypassCache) {
    const localHit = LOCAL_CACHE.get(key);
    if (localHit && localHit.expiresAt > Date.now()) {
      if (
        typeof principal.authVersion === "number" &&
        localHit.value.authVersion !== principal.authVersion
      ) {
        return deny(401, "Session has been revoked. Please sign in again.", userId, localHit.value.userRole);
      }
      return hydrateContext(localHit.value);
    }
    try {
      const redisHit = await cacheGet<Omit<AuthorizationContext, "permissionSet">>(key);
      if (redisHit) {
        LOCAL_CACHE.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: redisHit });
        if (
          typeof principal.authVersion === "number" &&
          redisHit.authVersion !== principal.authVersion
        ) {
          return deny(401, "Session has been revoked. Please sign in again.", userId, redisHit.userRole);
        }
        return hydrateContext(redisHit);
      }
    } catch {
      // Fallback to live DB lookup
    }
  }

  // Live DB identity verification (ensures deactivated/suspended users & revoked sessions fail immediately)
  const dbUser = await (prisma.user as any).findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      isActive: true,
      status: true,
      deletedAt: true,
      emailVerified: true,
      companyId: true,
      authVersion: true,
      staffProfile: {
        select: {
          id: true,
          companyId: true,
          jobTitle: true,
          department: true,
          employmentStatus: true,
          posRole: true,
          posPermissions: true,
          permissions: true,
          roleId: true,
          accessScope: true,
          assignedLocationIds: true,
          grantedPermissions: true,
          revokedPermissions: true,
          suspendedAt: true,
          role: {
            select: {
              id: true,
              name: true,
              permissions: true,
              isActive: true,
            },
          },
        },
      },
      userRoles: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              companyId: true,
              permissions: true,
              isActive: true,
            },
          },
        },
      },
    },
  });

  if (!dbUser || dbUser.deletedAt) {
    return deny(401, "Account not found or deleted", userId);
  }

  const dbRole = normalizeRole(dbUser.role);
  const dbAuthVersion = typeof dbUser.authVersion === "number" ? dbUser.authVersion : 1;

  if (dbUser.isActive === false || String(dbUser.status || "ACTIVE").toUpperCase() !== "ACTIVE") {
    return deny(403, "Forbidden: Account is inactive or suspended", userId, dbRole);
  }

  if (typeof principal.authVersion === "number" && principal.authVersion !== dbAuthVersion) {
    return deny(401, "Session has been revoked. Please sign in again.", userId, dbRole);
  }

  const isSuperAdmin = dbRole === "SUPER_ADMIN";

  // Resolve target company
  let effectiveCompanyId = targetCompanyId || dbUser.staffProfile?.companyId || dbUser.companyId || null;
  let companyOwnerId: string | null = null;

  if (effectiveCompanyId) {
    const comp = await prisma.company
      .findUnique({
        where: { id: effectiveCompanyId },
        select: { id: true, userId: true, deletedAt: true },
      })
      .catch(() => null);
    if (!comp || comp.deletedAt) {
      if (!isSuperAdmin) {
        return deny(404, "Company not found", userId, dbRole, effectiveCompanyId);
      }
    } else {
      companyOwnerId = comp.userId || null;
    }
  } else {
    const owned = await prisma.company
      .findFirst({
        where: { userId, AND: isUnset("deletedAt") },
        select: { id: true, userId: true },
      })
      .catch(() => null);
    if (owned) {
      effectiveCompanyId = owned.id;
      companyOwnerId = owned.userId || null;
    }
  }

  const isCompanyOwner = Boolean(effectiveCompanyId && companyOwnerId && companyOwnerId === userId);
  const staff = dbUser.staffProfile;
  const isStaffForCompany = Boolean(
    staff && (!effectiveCompanyId || staff.companyId === effectiveCompanyId),
  );

  // If user is strictly a staff member for this company (not owner/SUPER_ADMIN), enforce active employment
  if (isStaffForCompany && !isCompanyOwner && !isSuperAdmin) {
    if (staff.employmentStatus !== "ACTIVE" || staff.suspendedAt) {
      return deny(
        403,
        "Forbidden: Staff employment status is not active",
        userId,
        dbRole,
        effectiveCompanyId,
      );
    }
  }

  // Compute effective permissions
  let permissions: PermissionId[] = [];
  let roleId: string | null = null;
  let roleName: string | null = null;
  let accessScope: StaffAccessScopeValue = "COMPANY";
  let assignedLocationIds: string[] = [];
  let isCustomer = false;

  if (isSuperAdmin || isCompanyOwner) {
    permissions = [...ALL_PERMISSION_IDS];
    roleName = isSuperAdmin ? "SUPER_ADMIN" : "OWNER";
    accessScope = "COMPANY";
  } else if (dbRole === "ADMIN" && (!staff || staff.companyId === effectiveCompanyId) && (!effectiveCompanyId || dbUser.companyId === effectiveCompanyId)) {
    // Company-level ADMIN retains company admin permissions unless restricted by a custom Role on StaffProfile
    if (staff?.role && staff.role.isActive !== false) {
      roleId = staff.role.id;
      roleName = staff.role.name;
      permissions = normalizePermissions(staff.role.permissions);
    } else {
      permissions = [...ALL_PERMISSION_IDS];
      roleName = "ADMIN";
    }
    accessScope = (staff?.accessScope as StaffAccessScopeValue) || "COMPANY";
    assignedLocationIds = Array.isArray(staff?.assignedLocationIds) ? staff.assignedLocationIds : [];
  } else {
    const permSet = new Set<PermissionId>();
    let hasExplicitRole = false;

    if (isStaffForCompany && staff?.role && staff.role.isActive !== false) {
      hasExplicitRole = true;
      roleId = staff.role.id;
      roleName = staff.role.name;
      for (const p of normalizePermissions(staff.role.permissions)) {
        permSet.add(p);
      }
    }

    // Merge any UserRole assignments scoped to this company
    if (Array.isArray(dbUser.userRoles)) {
      for (const ur of dbUser.userRoles) {
        const r = ur?.role;
        if (r && r.isActive !== false && (!effectiveCompanyId || r.companyId === effectiveCompanyId)) {
          hasExplicitRole = true;
          if (!roleId) {
            roleId = r.id;
            roleName = r.name;
          }
          for (const p of normalizePermissions(r.permissions)) {
            permSet.add(p);
          }
        }
      }
    }

    // Legacy StaffProfile.permissions JSON support
    if (isStaffForCompany && staff?.permissions) {
      for (const p of normalizePermissions(staff.permissions)) {
        permSet.add(p);
      }
    }

    // Backward-compatible least-privilege fallback if no explicit Role is assigned yet
    isCustomer = !hasExplicitRole && !isStaffForCompany && CUSTOMER_ROLES.has(dbRole);
    if (!hasExplicitRole && !isCustomer) {
      const fallback = getFallbackPermissionsForLegacyStaff({
        userRole: dbRole,
        posRole: isStaffForCompany ? staff?.posRole : null,
        posPermissions: isStaffForCompany ? staff?.posPermissions : null,
        jobTitle: isStaffForCompany ? staff?.jobTitle : null,
      });
      for (const p of fallback) permSet.add(p);
      roleName = (isStaffForCompany && staff?.posRole) || dbRole;
    }

    // Apply individual grants and explicit revocations
    if (isStaffForCompany && Array.isArray(staff?.grantedPermissions)) {
      for (const p of normalizePermissions(staff.grantedPermissions)) {
        permSet.add(p);
      }
    }
    if (isStaffForCompany && Array.isArray(staff?.revokedPermissions)) {
      for (const p of staff.revokedPermissions) {
        permSet.delete(p as PermissionId);
      }
    }

    permissions = Array.from(permSet);
    accessScope = (isStaffForCompany && (staff?.accessScope as StaffAccessScopeValue)) || "COMPANY";
    assignedLocationIds =
      isStaffForCompany && Array.isArray(staff?.assignedLocationIds)
        ? staff.assignedLocationIds
        : [];
  }

  const rawCtx: Omit<AuthorizationContext, "permissionSet"> = {
    authorized: true,
    httpStatus: 200,
    userId,
    userRole: dbRole,
    companyId: effectiveCompanyId,
    isSuperAdmin,
    isCompanyOwner,
    isStaff: isStaffForCompany,
    isCustomer,
    staffProfileId: isStaffForCompany ? staff.id : null,
    roleId,
    roleName,
    accessScope,
    assignedLocationIds,
    permissions,
    employmentStatus: isStaffForCompany ? staff.employmentStatus : null,
    authVersion: dbAuthVersion,
  };

  LOCAL_CACHE.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: rawCtx });
  try {
    await cacheSet(key, rawCtx, CACHE_TTL_SEC);
  } catch {
    // Non-fatal
  }

  return hydrateContext(rawCtx);
}

// ============================================================================
// CENTRALIZED AUTHORIZATION PREDICATES
// ============================================================================

export function hasPermission(ctx: AuthorizationContext | null | undefined, permission: PermissionId | string): boolean {
  if (!ctx?.authorized) return false;
  if (ctx.isSuperAdmin || ctx.isCompanyOwner) return true;
  return ctx.permissionSet.has(permission);
}

export function hasAnyPermission(
  ctx: AuthorizationContext | null | undefined,
  permissions: (PermissionId | string)[],
): boolean {
  if (!ctx?.authorized) return false;
  if (ctx.isSuperAdmin || ctx.isCompanyOwner) return true;
  if (permissions.length === 0) return true;
  return permissions.some((p) => ctx.permissionSet.has(p));
}

export function hasAllPermissions(
  ctx: AuthorizationContext | null | undefined,
  permissions: (PermissionId | string)[],
): boolean {
  if (!ctx?.authorized) return false;
  if (ctx.isSuperAdmin || ctx.isCompanyOwner) return true;
  return permissions.every((p) => ctx.permissionSet.has(p));
}

export function canAccessStore(
  ctx: AuthorizationContext | null | undefined,
  storeOrLocationId?: string | null,
): boolean {
  if (!ctx?.authorized) return false;
  if (ctx.isSuperAdmin || ctx.isCompanyOwner) return true;
  if (ctx.accessScope === "COMPANY") return true;
  if (!storeOrLocationId) return false;
  if (
    ctx.accessScope === "ASSIGNED_STORES" ||
    ctx.accessScope === "ASSIGNED_BRANCHES" ||
    ctx.accessScope === "ASSIGNED_LOCATIONS"
  ) {
    return ctx.assignedLocationIds.includes(storeOrLocationId);
  }
  return false;
}

export function canAccessRoute(
  ctx: AuthorizationContext | null | undefined,
  pathname: string,
): { allowed: boolean; reason?: string; requiredPermissions?: PermissionId[] } {
  if (!ctx?.authorized) {
    return { allowed: false, reason: ctx?.reason || "Unauthorized" };
  }
  if (ctx.isSuperAdmin || ctx.isCompanyOwner) {
    return { allowed: true };
  }
  const policy = matchAdminRoutePolicy(pathname);
  if (!policy) {
    // Root `/admin/[slug]` dashboard is allowed for authenticated authorized members
    return { allowed: true };
  }
  if (policy.ownerOnly) {
    return {
      allowed: false,
      reason: `Access denied: ${policy.label} is restricted to company owners.`,
      requiredPermissions: policy.anyOf,
    };
  }
  if (!hasAnyPermission(ctx, policy.anyOf)) {
    return {
      allowed: false,
      reason: `Access denied: Missing required permission for ${policy.label}.`,
      requiredPermissions: policy.anyOf,
    };
  }
  return { allowed: true };
}

export function canAccessResource(
  ctx: AuthorizationContext | null | undefined,
  resource: {
    companyId?: string | null;
    locationId?: string | null;
    branchId?: string | null;
    storeId?: string | null;
    ownerUserId?: string | null;
    assignedStaffId?: string | null;
  },
): boolean {
  if (!ctx?.authorized) return false;
  if (ctx.isSuperAdmin) return true;

  // 1. Strict tenant/company boundary
  if (resource.companyId && ctx.companyId && resource.companyId !== ctx.companyId) {
    return false;
  }
  if (ctx.isCompanyOwner) return true;

  // 2. Store / Branch / Location scope
  const targetLocation = resource.locationId || resource.branchId || resource.storeId;
  if (
    targetLocation &&
    (ctx.accessScope === "ASSIGNED_STORES" ||
      ctx.accessScope === "ASSIGNED_BRANCHES" ||
      ctx.accessScope === "ASSIGNED_LOCATIONS")
  ) {
    if (!ctx.assignedLocationIds.includes(targetLocation)) {
      return false;
    }
  }

  // 3. OWN_RECORDS scope
  if (ctx.accessScope === "OWN_RECORDS") {
    const matchesUser = resource.ownerUserId && resource.ownerUserId === ctx.userId;
    const matchesStaff = resource.assignedStaffId && ctx.staffProfileId && resource.assignedStaffId === ctx.staffProfileId;
    if ((resource.ownerUserId || resource.assignedStaffId) && !matchesUser && !matchesStaff) {
      return false;
    }
  }

  return true;
}

export async function getAuthorizedStores(ctx: AuthorizationContext) {
  if (!ctx.authorized || !ctx.companyId) return [];

  const allLocations = await prisma.companyLocation
    .findMany({
      where: { companyId: ctx.companyId, visible: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        locationId: true,
        displayName: true,
        cityOverride: true,
        location: { select: { id: true, name: true, city: true, addressLine1: true } },
      },
    })
    .catch(() => []);

  const mapped = allLocations.map((cl) => ({
    id: cl.id,
    locationId: cl.locationId,
    name: cl.displayName || cl.location?.name || "Store Branch",
    city: cl.cityOverride || cl.location?.city || "",
    address: cl.location?.addressLine1 || "",
  }));

  if (ctx.isSuperAdmin || ctx.isCompanyOwner || ctx.accessScope === "COMPANY") {
    return mapped;
  }
  if (ctx.assignedLocationIds.length === 0) {
    return [];
  }
  const allowedSet = new Set(ctx.assignedLocationIds);
  return mapped.filter((loc) => allowedSet.has(loc.id) || allowedSet.has(loc.locationId));
}

export function getAuthorizedCompany(ctx: AuthorizationContext | null | undefined): string | null {
  return ctx?.authorized ? ctx.companyId : null;
}

export async function authorizeUser(
  principal: AuthPrincipalInput | null | undefined,
  options?: {
    companyId?: string | null;
    anyPermission?: PermissionId[];
    allPermissions?: PermissionId[];
    storeId?: string | null;
    pathname?: string | null;
  },
): Promise<{
  authorized: boolean;
  status: 200 | 401 | 403 | 404;
  error?: string;
  context: AuthorizationContext;
}> {
  const ctx = await resolveAuthorizationContext(principal, options?.companyId);
  if (!ctx.authorized) {
    return { authorized: false, status: ctx.httpStatus, error: ctx.reason, context: ctx };
  }
  if (options?.anyPermission && options.anyPermission.length > 0 && !hasAnyPermission(ctx, options.anyPermission)) {
    return {
      authorized: false,
      status: 403,
      error: `Forbidden: Requires one of [${options.anyPermission.join(", ")}]`,
      context: ctx,
    };
  }
  if (options?.allPermissions && options.allPermissions.length > 0 && !hasAllPermissions(ctx, options.allPermissions)) {
    return {
      authorized: false,
      status: 403,
      error: `Forbidden: Missing required permissions [${options.allPermissions.join(", ")}]`,
      context: ctx,
    };
  }
  if (options?.storeId && !canAccessStore(ctx, options.storeId)) {
    return {
      authorized: false,
      status: 403,
      error: "Forbidden: You are not assigned to the requested store/branch",
      context: ctx,
    };
  }
  if (options?.pathname) {
    const routeCheck = canAccessRoute(ctx, options.pathname);
    if (!routeCheck.allowed) {
      return {
        authorized: false,
        status: 403,
        error: routeCheck.reason || "Forbidden: Route access denied",
        context: ctx,
      };
    }
  }
  return { authorized: true, status: 200, context: ctx };
}

// ============================================================================
// PERMISSION PREVIEW & READ-ONLY STAFF ACCESS SIMULATOR
// ============================================================================

export interface ModuleAccessSummary {
  moduleId: PermissionModuleId;
  label: string;
  level: "FULL" | "LIMITED" | "VIEW_ONLY" | "NONE";
  grantedCount: number;
  totalCount: number;
  grantedLabels: string[];
}

export interface PermissionPreviewResult {
  effectivePermissions: PermissionId[];
  can: string[];
  cannot: string[];
  modules: ModuleAccessSummary[];
  recommendedLandingPath: string;
}

export function buildPermissionPreview(opts: {
  slug: string;
  rolePermissions?: string[];
  grantedPermissions?: string[];
  revokedPermissions?: string[];
  accessScope?: StaffAccessScopeValue;
  assignedStoreNames?: string[];
}): PermissionPreviewResult {
  const set = new Set<PermissionId>();
  for (const p of normalizePermissions(opts.rolePermissions)) set.add(p);
  for (const p of normalizePermissions(opts.grantedPermissions)) set.add(p);
  for (const p of opts.revokedPermissions || []) set.delete(p as PermissionId);

  const effectivePermissions = Array.from(set);
  const can: string[] = [];
  const cannot: string[] = [];
  const modules: ModuleAccessSummary[] = [];

  for (const mod of PERMISSION_MODULES) {
    const defs = PERMISSION_DEFINITIONS.filter((d) => d.module === mod.id);
    const granted = defs.filter((d) => set.has(d.id));
    let level: ModuleAccessSummary["level"] = "NONE";
    if (granted.length === 0) {
      level = "NONE";
      cannot.push(`Access ${mod.label}`);
    } else if (granted.length === defs.length) {
      level = "FULL";
      can.push(`Full access to ${mod.label}`);
    } else if (granted.every((g) => g.action === "view")) {
      level = "VIEW_ONLY";
      can.push(`View ${mod.label} (read-only)`);
    } else {
      level = "LIMITED";
      can.push(`${mod.label}: ${granted.map((g) => g.label).join(", ")}`);
    }

    modules.push({
      moduleId: mod.id,
      label: mod.label,
      level,
      grantedCount: granted.length,
      totalCount: defs.length,
      grantedLabels: granted.map((g) => g.label),
    });
  }

  if (
    opts.accessScope &&
    opts.accessScope !== "COMPANY" &&
    opts.assignedStoreNames &&
    opts.assignedStoreNames.length > 0
  ) {
    cannot.push(`Access stores outside: ${opts.assignedStoreNames.join(", ")}`);
  }

  return {
    effectivePermissions,
    can,
    cannot,
    modules,
    recommendedLandingPath: getRecommendedStaffLandingPath(opts.slug, set),
  };
}
