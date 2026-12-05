"use strict";
/**
 * lib/rbac/authorize.ts
 *
 * Single authoritative RBAC & tenant/store authorization engine for SalesmanPro.
 * Consulted by API handlers (withApiHandler), Server Components/Layouts,
 * route-access evaluator, and Desktop/Android auth/sync endpoints.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.invalidateUserAuthCache = invalidateUserAuthCache;
exports.resolveAuthorizationContext = resolveAuthorizationContext;
exports.hasPermission = hasPermission;
exports.hasAnyPermission = hasAnyPermission;
exports.hasAllPermissions = hasAllPermissions;
exports.canAccessStore = canAccessStore;
exports.canAccessRoute = canAccessRoute;
exports.canAccessResource = canAccessResource;
exports.getAuthorizedStores = getAuthorizedStores;
exports.getAuthorizedCompany = getAuthorizedCompany;
exports.authorizeUser = authorizeUser;
exports.buildPermissionPreview = buildPermissionPreview;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const cache_1 = require("@/lib/cache");
const tenantScope_1 = require("@/lib/auth/tenantScope");
const authorization_1 = require("@/lib/auth/authorization");
const permissions_1 = require("./permissions");
const roleTemplates_1 = require("./roleTemplates");
const routePolicies_1 = require("./routePolicies");
const LOCAL_CACHE = new Map();
const CACHE_TTL_MS = 30_000;
const CACHE_TTL_SEC = 30;
function cacheKey(userId, companyId) {
    return `rbac:ctx:${userId}:${companyId || "default"}`;
}
async function invalidateUserAuthCache(userId, companyId) {
    for (const key of Array.from(LOCAL_CACHE.keys())) {
        if (key.startsWith(`rbac:ctx:${userId}:`)) {
            LOCAL_CACHE.delete(key);
        }
    }
    try {
        await (0, cache_1.cacheDel)(`rbac:ctx:${userId}:*`);
        if (companyId) {
            await (0, cache_1.cacheDel)(cacheKey(userId, companyId));
        }
    }
    catch {
        // Cache invalidation is best-effort; local cache already cleared
    }
}
function hydrateContext(raw) {
    return {
        ...raw,
        permissionSet: new Set(raw.permissions),
    };
}
function deny(httpStatus, reason, userId = "", userRole = "USER", companyId = null) {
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
        staffProfileId: null,
        roleId: null,
        roleName: null,
        accessScope: "OWN_RECORDS",
        assignedLocationIds: [],
        permissions: [],
        permissionSet: new Set(),
        employmentStatus: null,
        authVersion: 0,
    };
}
/**
 * Resolves the live, authoritative AuthorizationContext for a user + optional target companyId.
 * Always verifies DB account status, authVersion (for instant revocation), and active staff status.
 */
async function resolveAuthorizationContext(principal, requestedCompanyId, options) {
    const userId = principal?.id || principal?.sub || "";
    if (!principal || !userId || !(0, tenantScope_1.isValidObjectId)(userId)) {
        return deny(401, "Unauthorized: Valid session required");
    }
    const targetCompanyId = requestedCompanyId && (0, tenantScope_1.isValidObjectId)(requestedCompanyId)
        ? requestedCompanyId.trim()
        : principal.companyId && (0, tenantScope_1.isValidObjectId)(principal.companyId)
            ? principal.companyId.trim()
            : null;
    const key = cacheKey(userId, targetCompanyId);
    if (!options?.bypassCache) {
        const localHit = LOCAL_CACHE.get(key);
        if (localHit && localHit.expiresAt > Date.now()) {
            if (typeof principal.authVersion === "number" &&
                localHit.value.authVersion !== principal.authVersion) {
                return deny(401, "Session has been revoked. Please sign in again.", userId, localHit.value.userRole);
            }
            return hydrateContext(localHit.value);
        }
        try {
            const redisHit = await (0, cache_1.cacheGet)(key);
            if (redisHit) {
                LOCAL_CACHE.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: redisHit });
                if (typeof principal.authVersion === "number" &&
                    redisHit.authVersion !== principal.authVersion) {
                    return deny(401, "Session has been revoked. Please sign in again.", userId, redisHit.userRole);
                }
                return hydrateContext(redisHit);
            }
        }
        catch {
            // Fallback to live DB lookup
        }
    }
    // Live DB identity verification (ensures deactivated/suspended users & revoked sessions fail immediately)
    const dbUser = await prismadb_1.default.user.findUnique({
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
    const dbRole = (0, authorization_1.normalizeRole)(dbUser.role);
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
    let companyOwnerId = null;
    if (effectiveCompanyId) {
        const comp = await prismadb_1.default.company
            .findUnique({
            where: { id: effectiveCompanyId },
            select: { id: true, userId: true, deletedAt: true },
        })
            .catch(() => null);
        if (!comp || comp.deletedAt) {
            if (!isSuperAdmin) {
                return deny(404, "Company not found", userId, dbRole, effectiveCompanyId);
            }
        }
        else {
            companyOwnerId = comp.userId || null;
        }
    }
    else {
        const owned = await prismadb_1.default.company
            .findFirst({
            where: { userId, deletedAt: null },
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
    const isStaffForCompany = Boolean(staff && (!effectiveCompanyId || staff.companyId === effectiveCompanyId));
    // If user is strictly a staff member for this company (not owner/SUPER_ADMIN), enforce active employment
    if (isStaffForCompany && !isCompanyOwner && !isSuperAdmin) {
        if (staff.employmentStatus !== "ACTIVE" || staff.suspendedAt) {
            return deny(403, "Forbidden: Staff employment status is not active", userId, dbRole, effectiveCompanyId);
        }
    }
    // Compute effective permissions
    let permissions = [];
    let roleId = null;
    let roleName = null;
    let accessScope = "COMPANY";
    let assignedLocationIds = [];
    if (isSuperAdmin || isCompanyOwner) {
        permissions = [...permissions_1.ALL_PERMISSION_IDS];
        roleName = isSuperAdmin ? "SUPER_ADMIN" : "OWNER";
        accessScope = "COMPANY";
    }
    else if (dbRole === "ADMIN" && (!staff || staff.companyId === effectiveCompanyId) && (!effectiveCompanyId || dbUser.companyId === effectiveCompanyId)) {
        // Company-level ADMIN retains company admin permissions unless restricted by a custom Role on StaffProfile
        if (staff?.role && staff.role.isActive !== false) {
            roleId = staff.role.id;
            roleName = staff.role.name;
            permissions = (0, permissions_1.normalizePermissions)(staff.role.permissions);
        }
        else {
            permissions = [...permissions_1.ALL_PERMISSION_IDS];
            roleName = "ADMIN";
        }
        accessScope = staff?.accessScope || "COMPANY";
        assignedLocationIds = Array.isArray(staff?.assignedLocationIds) ? staff.assignedLocationIds : [];
    }
    else {
        const permSet = new Set();
        let hasExplicitRole = false;
        if (isStaffForCompany && staff?.role && staff.role.isActive !== false) {
            hasExplicitRole = true;
            roleId = staff.role.id;
            roleName = staff.role.name;
            for (const p of (0, permissions_1.normalizePermissions)(staff.role.permissions)) {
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
                    for (const p of (0, permissions_1.normalizePermissions)(r.permissions)) {
                        permSet.add(p);
                    }
                }
            }
        }
        // Legacy StaffProfile.permissions JSON support
        if (isStaffForCompany && staff?.permissions) {
            for (const p of (0, permissions_1.normalizePermissions)(staff.permissions)) {
                permSet.add(p);
            }
        }
        // Backward-compatible least-privilege fallback if no explicit Role is assigned yet
        if (!hasExplicitRole) {
            const fallback = (0, roleTemplates_1.getFallbackPermissionsForLegacyStaff)({
                userRole: dbRole,
                posRole: isStaffForCompany ? staff?.posRole : null,
                posPermissions: isStaffForCompany ? staff?.posPermissions : null,
                jobTitle: isStaffForCompany ? staff?.jobTitle : null,
            });
            for (const p of fallback)
                permSet.add(p);
            roleName = (isStaffForCompany && staff?.posRole) || dbRole;
        }
        // Apply individual grants and explicit revocations
        if (isStaffForCompany && Array.isArray(staff?.grantedPermissions)) {
            for (const p of (0, permissions_1.normalizePermissions)(staff.grantedPermissions)) {
                permSet.add(p);
            }
        }
        if (isStaffForCompany && Array.isArray(staff?.revokedPermissions)) {
            for (const p of staff.revokedPermissions) {
                permSet.delete(p);
            }
        }
        permissions = Array.from(permSet);
        accessScope = (isStaffForCompany && staff?.accessScope) || "COMPANY";
        assignedLocationIds =
            isStaffForCompany && Array.isArray(staff?.assignedLocationIds)
                ? staff.assignedLocationIds
                : [];
    }
    const rawCtx = {
        authorized: true,
        httpStatus: 200,
        userId,
        userRole: dbRole,
        companyId: effectiveCompanyId,
        isSuperAdmin,
        isCompanyOwner,
        isStaff: isStaffForCompany,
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
        await (0, cache_1.cacheSet)(key, rawCtx, CACHE_TTL_SEC);
    }
    catch {
        // Non-fatal
    }
    return hydrateContext(rawCtx);
}
// ============================================================================
// CENTRALIZED AUTHORIZATION PREDICATES
// ============================================================================
function hasPermission(ctx, permission) {
    if (!ctx?.authorized)
        return false;
    if (ctx.isSuperAdmin || ctx.isCompanyOwner)
        return true;
    return ctx.permissionSet.has(permission);
}
function hasAnyPermission(ctx, permissions) {
    if (!ctx?.authorized)
        return false;
    if (ctx.isSuperAdmin || ctx.isCompanyOwner)
        return true;
    if (permissions.length === 0)
        return true;
    return permissions.some((p) => ctx.permissionSet.has(p));
}
function hasAllPermissions(ctx, permissions) {
    if (!ctx?.authorized)
        return false;
    if (ctx.isSuperAdmin || ctx.isCompanyOwner)
        return true;
    return permissions.every((p) => ctx.permissionSet.has(p));
}
function canAccessStore(ctx, storeOrLocationId) {
    if (!ctx?.authorized)
        return false;
    if (ctx.isSuperAdmin || ctx.isCompanyOwner)
        return true;
    if (ctx.accessScope === "COMPANY")
        return true;
    if (!storeOrLocationId)
        return false;
    if (ctx.accessScope === "ASSIGNED_STORES" ||
        ctx.accessScope === "ASSIGNED_BRANCHES" ||
        ctx.accessScope === "ASSIGNED_LOCATIONS") {
        return ctx.assignedLocationIds.includes(storeOrLocationId);
    }
    return false;
}
function canAccessRoute(ctx, pathname) {
    if (!ctx?.authorized) {
        return { allowed: false, reason: ctx?.reason || "Unauthorized" };
    }
    if (ctx.isSuperAdmin || ctx.isCompanyOwner) {
        return { allowed: true };
    }
    const policy = (0, routePolicies_1.matchAdminRoutePolicy)(pathname);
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
function canAccessResource(ctx, resource) {
    if (!ctx?.authorized)
        return false;
    if (ctx.isSuperAdmin)
        return true;
    // 1. Strict tenant/company boundary
    if (resource.companyId && ctx.companyId && resource.companyId !== ctx.companyId) {
        return false;
    }
    if (ctx.isCompanyOwner)
        return true;
    // 2. Store / Branch / Location scope
    const targetLocation = resource.locationId || resource.branchId || resource.storeId;
    if (targetLocation &&
        (ctx.accessScope === "ASSIGNED_STORES" ||
            ctx.accessScope === "ASSIGNED_BRANCHES" ||
            ctx.accessScope === "ASSIGNED_LOCATIONS")) {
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
async function getAuthorizedStores(ctx) {
    if (!ctx.authorized || !ctx.companyId)
        return [];
    const allLocations = await prismadb_1.default.companyLocation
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
function getAuthorizedCompany(ctx) {
    return ctx?.authorized ? ctx.companyId : null;
}
async function authorizeUser(principal, options) {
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
function buildPermissionPreview(opts) {
    const set = new Set();
    for (const p of (0, permissions_1.normalizePermissions)(opts.rolePermissions))
        set.add(p);
    for (const p of (0, permissions_1.normalizePermissions)(opts.grantedPermissions))
        set.add(p);
    for (const p of opts.revokedPermissions || [])
        set.delete(p);
    const effectivePermissions = Array.from(set);
    const can = [];
    const cannot = [];
    const modules = [];
    for (const mod of permissions_1.PERMISSION_MODULES) {
        const defs = permissions_1.PERMISSION_DEFINITIONS.filter((d) => d.module === mod.id);
        const granted = defs.filter((d) => set.has(d.id));
        let level = "NONE";
        if (granted.length === 0) {
            level = "NONE";
            cannot.push(`Access ${mod.label}`);
        }
        else if (granted.length === defs.length) {
            level = "FULL";
            can.push(`Full access to ${mod.label}`);
        }
        else if (granted.every((g) => g.action === "view")) {
            level = "VIEW_ONLY";
            can.push(`View ${mod.label} (read-only)`);
        }
        else {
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
    if (opts.accessScope &&
        opts.accessScope !== "COMPANY" &&
        opts.assignedStoreNames &&
        opts.assignedStoreNames.length > 0) {
        cannot.push(`Access stores outside: ${opts.assignedStoreNames.join(", ")}`);
    }
    return {
        effectivePermissions,
        can,
        cannot,
        modules,
        recommendedLandingPath: (0, routePolicies_1.getRecommendedStaffLandingPath)(opts.slug, set),
    };
}
