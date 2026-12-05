"use strict";
/**
 * lib/auth/tenantScope.ts
 *
 * Authoritative Multi-Tenant Identity & Scope Resolution Engine.
 *
 * Enforces zero-trust tenant isolation across the SalesmanPro API platform:
 * 1. Resolves trusted tenant/company identity from verified session credentials.
 * 2. Prohibits cross-tenant data exfiltration (IDOR/BOLA).
 * 3. Verifies company ownership or staff membership server-side.
 * 4. Prevents empty-filter database leaks (where omitting companyId returned all records).
 * 5. Validates MongoDB ObjectId format to prevent Prisma P2023 database crashes.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidObjectId = isValidObjectId;
exports.resolveAuthorizedCompany = resolveAuthorizedCompany;
exports.buildTenantWhere = buildTenantWhere;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const authorization_1 = require("@/lib/auth/authorization");
/**
 * Validates whether a string is a valid 24-character hexadecimal MongoDB ObjectId.
 */
function isValidObjectId(id) {
    if (!id || typeof id !== "string")
        return false;
    return /^[0-9a-fA-F]{24}$/.test(id.trim());
}
/**
 * Resolves and strictly validates that the authenticated principal is authorized
 * to read or mutate resources under the specified or implied companyId.
 *
 * @param user The authenticated user from NextAuth session token
 * @param requestedCompanyId Optional companyId requested in query string or body
 * @param options Configuration options for tenant enforcement
 */
async function resolveAuthorizedCompany(userOrContext, requestedCompanyId, options = {
    allowPlatformSuperAdmin: true,
    requireActiveAccount: true,
}) {
    // Support both VerifiedUser or HandlerContext passed as first argument
    const user = userOrContext?.user || userOrContext;
    const effectiveUserId = user?.id || user?.sub;
    if (!user || !effectiveUserId) {
        return {
            authorized: false,
            error: "Unauthorized: Valid session required",
            status: 401,
        };
    }
    // Ensure user.id is populated for all subsequent database queries
    if (!user.id && effectiveUserId) {
        user.id = effectiveUserId;
    }
    if (options.requireActiveAccount && (user.isActive === false || String(user.status || "").toUpperCase() === "SUSPENDED" || String(user.status || "").toUpperCase() === "INACTIVE")) {
        return {
            authorized: false,
            error: "Forbidden: Account is inactive or suspended",
            status: 403,
        };
    }
    const role = (0, authorization_1.normalizeRole)(user.role);
    // Platform SUPER_ADMIN has cross-tenant oversight if explicitly enabled
    if (options.allowPlatformSuperAdmin && role === "SUPER_ADMIN") {
        if (requestedCompanyId) {
            return { authorized: true, companyId: requestedCompanyId, status: 200 };
        }
        if (user.companyId) {
            return { authorized: true, companyId: user.companyId, status: 200 };
        }
        // Check if super-admin owns any company
        try {
            const owned = await prismadb_1.default.company.findFirst({
                where: { userId: user.id },
                select: { id: true },
            });
            return {
                authorized: true,
                companyId: owned?.id,
                status: 200,
            };
        }
        catch {
            return { authorized: true, companyId: undefined, status: 200 };
        }
    }
    const targetCompanyId = requestedCompanyId?.trim();
    // If user has a direct companyId on their token matching target (or target omitted)
    if (user.companyId) {
        if (!targetCompanyId || targetCompanyId === user.companyId) {
            return { authorized: true, companyId: user.companyId, status: 200 };
        }
    }
    // If targetCompanyId was specified and differs from user's primary companyId,
    // we first validate format to prevent Prisma P2023 crashes or unnecessary queries.
    if (targetCompanyId) {
        if (!isValidObjectId(targetCompanyId)) {
            return {
                authorized: false,
                error: "Invalid company identifier or format",
                status: 400,
            };
        }
        try {
            const company = await prismadb_1.default.company.findUnique({
                where: { id: targetCompanyId },
                select: { id: true, userId: true, slug: true },
            });
            if (!company) {
                return {
                    authorized: false,
                    error: "Company tenant not found",
                    status: 404,
                };
            }
            const canonicalCompanyId = company.id;
            // If user has a direct companyId on their token matching canonical companyId
            if (user.companyId && user.companyId === canonicalCompanyId) {
                return { authorized: true, companyId: canonicalCompanyId, status: 200 };
            }
            // Check ownership
            if (company.userId && company.userId === user.id) {
                return { authorized: true, companyId: canonicalCompanyId, status: 200 };
            }
            // Check staff profile or any vertical role membership on this company
            const [staff, salesAgent, educator, headTeacher, driver, doctor, hostelStaff, propertyOwner,] = await Promise.all([
                prismadb_1.default.staffProfile
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId, employmentStatus: "ACTIVE" }, select: { id: true, companyId: true } })
                    .catch(() => null),
                prismadb_1.default.salesAgent
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId, isActive: true }, select: { id: true } })
                    .catch(() => null),
                prismadb_1.default.educator
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId }, select: { id: true } })
                    .catch(() => null),
                prismadb_1.default.headTeacher
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId }, select: { id: true } })
                    .catch(() => null),
                prismadb_1.default.transportDriver
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId }, select: { id: true } })
                    .catch(() => null),
                prismadb_1.default.doctor
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId }, select: { id: true } })
                    .catch(() => null),
                prismadb_1.default.hostelStaff
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId }, select: { id: true } })
                    .catch(() => null),
                prismadb_1.default.propertyOwner
                    .findFirst({ where: { userId: user.id, companyId: canonicalCompanyId, isActive: true }, select: { id: true } })
                    .catch(() => null),
            ]);
            if ((staff && staff.companyId === canonicalCompanyId) ||
                salesAgent ||
                educator ||
                headTeacher ||
                driver ||
                doctor ||
                hostelStaff ||
                propertyOwner) {
                return { authorized: true, companyId: canonicalCompanyId, status: 200 };
            }
            // Check general company admin access helper
            const hasAdminAccess = (0, authorization_1.canAccessCompanyAdmin)({
                user: {
                    id: user.id,
                    role: user.role,
                    companyId: user.companyId,
                    isActive: user.isActive,
                    emailVerified: user.emailVerified,
                },
                company: { id: company.id, userId: company.userId },
                staffCompanyId: staff?.companyId,
            });
            if (hasAdminAccess) {
                return { authorized: true, companyId: canonicalCompanyId, status: 200 };
            }
            return {
                authorized: false,
                error: "Forbidden: You do not have access to this tenant company",
                status: 403,
            };
        }
        catch (err) {
            // If user's primary companyId is already bound to another tenant, reject cross-tenant access with 403
            if (user.companyId && user.companyId !== targetCompanyId) {
                return {
                    authorized: false,
                    error: "Forbidden: You do not have access to this tenant company",
                    status: 403,
                };
            }
            return {
                authorized: false,
                error: "Failed to verify tenant company credentials",
                status: 500,
            };
        }
    }
    // If targetCompanyId was omitted and user token lacked companyId, resolve owned company
    try {
        const ownedCompany = await prismadb_1.default.company.findFirst({
            where: { userId: user.id },
            select: { id: true },
        });
        if (ownedCompany) {
            return { authorized: true, companyId: ownedCompany.id, status: 200 };
        }
        // Fallback: check active staff profile
        const staffProfile = await prismadb_1.default.staffProfile.findFirst({
            where: { userId: user.id, employmentStatus: "ACTIVE" },
            select: { companyId: true },
        });
        if (staffProfile?.companyId) {
            return { authorized: true, companyId: staffProfile.companyId, status: 200 };
        }
    }
    catch { }
    return {
        authorized: false,
        error: "No authorized tenant company associated with this account",
        status: 403,
    };
}
/**
 * Builds a strict tenant-scoped Prisma WHERE clause.
 * Guarantees that query operations can NEVER execute with an empty tenant filter.
 */
function buildTenantWhere(authorizedCompanyId, filter = {}) {
    if (!authorizedCompanyId || typeof authorizedCompanyId !== "string") {
        throw new Error("SECURITY_ERROR: authorizedCompanyId is required for tenant-scoped query");
    }
    return {
        ...filter,
        companyId: authorizedCompanyId,
    };
}
