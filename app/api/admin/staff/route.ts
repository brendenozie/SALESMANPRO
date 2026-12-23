import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { enforceStaffLimit } from "@/lib/subscriptions/enforce-limits";
import { hashPOSCode } from "@/lib/pos/posStaffService";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { hasAnyPermission, invalidateUserAuthCache, mapCanonicalToPosPermissions, normalizePermissions, recordRbacAuditLog, grantProblem, holdsEverything, permissionsFrom, scopeProblem } from "@/lib/rbac";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const createStaffSchema = z
  .object({
    userId: z.string().trim().optional(),
    name: z.string().trim().optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().optional(),
    profilePicture: z.string().trim().optional(),
    jobTitle: z.string().trim().min(1, "Job title is required"),
    department: z.string().trim().min(1, "Department is required"),
    employmentStatus: z.enum(["ACTIVE", "ON_LEAVE", "TERMINATED"]).optional(),
    startDate: z.string().optional(),
    loginCode: z.string().trim().optional(),
    role: z.string().trim().optional(),
    roleId: z.string().trim().optional().nullable(),
    accessScope: z
      .enum(["COMPANY", "ASSIGNED_STORES", "ASSIGNED_BRANCHES", "ASSIGNED_LOCATIONS", "OWN_RECORDS"])
      .optional(),
    assignedLocationIds: z.array(z.string()).optional(),
    grantedPermissions: z.array(z.string()).optional(),
    revokedPermissions: z.array(z.string()).optional(),
    posRole: z.string().trim().optional(),
    posPermissions: z.array(z.string()).optional(),
  })
  .passthrough();

const ALLOWED_STAFF_USER_ROLES = new Set(["STAFF", "STAFF_MEMBER", "ADMIN", "AGENT", "RIDER", "STORE_DRIVER", "SERVICE_PROVIDER", "EDUCATOR", "EDITOR", "WRITER", "ANALYST", "MODERATOR"]);

/** What any new staff member starts with when no role is chosen. */
const NEW_STAFF_DEFAULT = permissionsFrom({ userRole: "STAFF", posRole: "CASHIER" });

function formatStaffData(staffMember: any, includePin: boolean) {
  const userName = staffMember.user?.name || "N/A";
  const userEmail = staffMember.user?.email || "N/A";
  const userPhone = staffMember.user?.phone || "N/A";
  const userProfilePicture =
    staffMember.user?.profilePicture ||
    `https://placehold.co/100x100/A7F3D0/0D9488?text=${userName ? userName.charAt(0) : "?"}${userName ? userName.charAt(1) : ""}`;

  return {
    id: staffMember.id,
    userId: staffMember.userId,
    name: userName,
    email: userEmail,
    phone: userPhone,
    profilePicture: userProfilePicture,
    userRole: staffMember.user?.role || "STAFF",
    userStatus: staffMember.user?.status || "ACTIVE",
    isActive: staffMember.user?.isActive !== false && staffMember.employmentStatus === "ACTIVE" && !staffMember.suspendedAt,
    lastLogin: staffMember.user?.lastLogin || null,
    jobTitle: staffMember.jobTitle || "N/A",
    department: staffMember.department || "N/A",
    employmentStatus: staffMember.employmentStatus,
    suspendedAt: staffMember.suspendedAt || null,
    suspendedReason: staffMember.suspendedReason || null,
    roleId: staffMember.roleId || null,
    roleName: staffMember.role?.name || staffMember.posRole || staffMember.user?.role || "STAFF",
    rolePermissions: normalizePermissions(staffMember.role?.permissions),
    accessScope: staffMember.accessScope || "COMPANY",
    assignedLocationIds: Array.isArray(staffMember.assignedLocationIds) ? staffMember.assignedLocationIds : [],
    grantedPermissions: Array.isArray(staffMember.grantedPermissions) ? staffMember.grantedPermissions : [],
    revokedPermissions: Array.isArray(staffMember.revokedPermissions) ? staffMember.revokedPermissions : [],
    posRole: staffMember.posRole || "CASHIER",
    posPermissions: Array.isArray(staffMember.posPermissions) ? staffMember.posPermissions : [],
    isPosActive: staffMember.isPosActive !== false,
    loginCode: includePin ? staffMember.loginCode || null : null,
    hasLoginCode: Boolean(staffMember.loginCode || staffMember.codeHash),
    startDate: staffMember.startDate ? new Date(staffMember.startDate).toLocaleDateString() : "N/A",
    createdAt: staffMember.createdAt ? new Date(staffMember.createdAt).toLocaleDateString() : "N/A",
  };
}

// GET all staff
async function getAllStaff(req: Request, context: any) {
  const { searchParams } = new URL(req.url);
  const companyId = context.companyId;
  const searchTerm = searchParams.get("searchTerm") || "";
  const filterStatus = searchParams.get("filterStatus");

  if (!companyId) return formatResponse(false, null, "Missing companyId", 400);

  // A PIN signs you in as that person, so only someone with full access sees them all. Others share one at a time.
  const includePin = holdsEverything(context.authContext);

  try {
    const whereClause: any = { companyId };
    if (filterStatus && filterStatus !== "All") whereClause.employmentStatus = filterStatus;

    const cacheKey = buildTenantCacheKey(companyId, "staff", {
      filterStatus: filterStatus || "All",
      includePin: includePin ? "1" : "0",
      scope: context.authContext?.accessScope || "COMPANY",
    });

    if (!searchTerm) {
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}
    }

    let staffMembers = await (prisma.staffProfile as any).findMany({
      where: whereClause,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            profilePicture: true,
            role: true,
            status: true,
            isActive: true,
            lastLogin: true,
          },
        },
        role: {
          select: { id: true, name: true, permissions: true, isActive: true },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 200,
    });

    // Store-scoped managers only see staff overlapping their assigned stores (or unassigned)
    if (
      context.authContext &&
      !context.authContext.isCompanyOwner &&
      !context.authContext.isSuperAdmin &&
      context.authContext.accessScope !== "COMPANY" &&
      context.authContext.assignedLocationIds.length > 0
    ) {
      const allowedSet = new Set(context.authContext.assignedLocationIds);
      staffMembers = staffMembers.filter((m: any) => {
        const locs: string[] = Array.isArray(m.assignedLocationIds) ? m.assignedLocationIds : [];
        return locs.length === 0 || locs.some((locId) => allowedSet.has(locId));
      });
    }

    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      staffMembers = staffMembers.filter(
        (m: any) =>
          m.user?.name?.toLowerCase().includes(lowerSearch) ||
          m.user?.email?.toLowerCase().includes(lowerSearch) ||
          m.user?.phone?.toLowerCase().includes(lowerSearch) ||
          m.jobTitle?.toLowerCase().includes(lowerSearch) ||
          m.department?.toLowerCase().includes(lowerSearch) ||
          m.role?.name?.toLowerCase().includes(lowerSearch),
      );
    }

    const enrichedStaff = staffMembers.map((m: any) => formatStaffData(m, includePin));

    if (!searchTerm) {
      try {
        await cacheSet(cacheKey, enrichedStaff, 30);
      } catch {}
    }

    return formatResponse(true, enrichedStaff, "Staff fetched successfully", 200);
  } catch (err) {
    console.error("GET /api/admin/staff error:", err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

// POST create new staff
async function createStaff(req: Request, context: any) {
  const parsed_body = await parseJsonBody(req, createStaffSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data;
  const companyId = context.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Missing companyId", 400);
  }

  // Subscription Plan Enforcement: Staff User Limit
  const staffCheck = await enforceStaffLimit(companyId);
  if (!staffCheck.allowed) {
    return formatResponse(
      false,
      { upgradeRequired: staffCheck.upgradeRequired, currentCount: staffCheck.currentCount, limit: staffCheck.limit },
      staffCheck.message,
      403,
    );
  }

  try {
    let user: any = null;

    if (body.userId && isValidObjectId(body.userId)) {
      user = await prisma.user.findUnique({ where: { id: body.userId } });
      if (!user) {
        return formatResponse(false, null, "Selected user not found", 404);
      }
      // Prevent cross-company hijacking of another company's user
      if (user.companyId && user.companyId !== companyId && !context.authContext?.isSuperAdmin) {
        return formatResponse(false, null, "User already belongs to another company", 403);
      }
    } else {
      if (!body.name || !body.email) {
        return formatResponse(false, null, "Missing required fields: name and email (or userId)", 400);
      }
      user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
      if (user?.companyId && user.companyId !== companyId && !context.authContext?.isSuperAdmin) {
        return formatResponse(false, null, "User already belongs to another company", 403);
      }
    }
    if (user && !context.authContext?.isSuperAdmin && (await prisma.company.count({ where: { userId: user.id, id: { not: companyId } } })) > 0) {
      return formatResponse(false, null, "User already belongs to another company", 403);
    }

    // Determine safe User.role (never allow SUPER_ADMIN / GHUBA_ADMIN escalation)
    const requestedRole = String(body.role || "STAFF").toUpperCase();
    const safeUserRole = ALLOWED_STAFF_USER_ROLES.has(requestedRole) ? requestedRole : "STAFF";

    // Checked before any account is created.
    const chosenRole =
      body.roleId && isValidObjectId(body.roleId)
        ? await prisma.role.findFirst({ where: { id: body.roleId, companyId }, select: { permissions: true } })
        : null;
    const problem =
      grantProblem(
        context.authContext,
        permissionsFrom({
          userRole: user && !["USER", "CONSUMER"].includes(user.role) ? user.role : safeUserRole,
          rolePermissions: chosenRole ? chosenRole.permissions : null,
          grantedPermissions: body.grantedPermissions,
          revokedPermissions: body.revokedPermissions,
          posRole: body.posRole || "CASHIER",
          posPermissions: body.posPermissions,
          jobTitle: body.jobTitle,
        }),
        NEW_STAFF_DEFAULT,
      ) || scopeProblem(context.authContext, body.accessScope || "COMPANY", body.assignedLocationIds);
    if (problem) return formatResponse(false, null, problem, 403);

    if (!user) {
      user = await prisma.user.create({
        data: {
          name: body.name!,
          email: body.email!.toLowerCase(),
          phone: body.phone,
          profilePicture: body.profilePicture,
          role: safeUserRole as any,
          companyId,
          isActive: true,
          status: "ACTIVE",
        },
      });
    } else {
      const updateUserData: Record<string, any> = {};
      if (!user.companyId) updateUserData.companyId = companyId;
      if (user.role === "USER" || user.role === "CONSUMER") {
        updateUserData.role = safeUserRole;
      }
      if (Object.keys(updateUserData).length > 0) {
        user = await prisma.user.update({ where: { id: user.id }, data: updateUserData });
      }
    }

    const existingStaff = await prisma.staffProfile.findUnique({ where: { userId: user.id } });
    if (existingStaff) {
      return formatResponse(false, null, "Staff profile already exists for this user", 409);
    }

    // Validate optional roleId belongs to this company
    let resolvedRoleId: string | undefined;
    let rolePerms: string[] = [];
    if (body.roleId && isValidObjectId(body.roleId)) {
      const roleRec = await prisma.role.findFirst({
        where: { id: body.roleId, companyId },
        select: { id: true, permissions: true },
      });
      if (!roleRec) {
        return formatResponse(false, null, "Selected role does not belong to this company", 400);
      }
      resolvedRoleId = roleRec.id;
      rolePerms = normalizePermissions(roleRec.permissions);
    }

    // Validate assignedLocationIds belong to this company
    let validatedLocationIds: string[] = [];
    if (Array.isArray(body.assignedLocationIds) && body.assignedLocationIds.length > 0) {
      const validLocs = await prisma.companyLocation.findMany({
        where: { companyId, id: { in: body.assignedLocationIds.filter(isValidObjectId) } },
        select: { id: true },
      });
      validatedLocationIds = validLocs.map((l) => l.id);
    }

    const grantedPermissions = normalizePermissions(body.grantedPermissions);
    const revokedPermissions = normalizePermissions(body.revokedPermissions);
    const finalLoginCode =
      (body.loginCode && String(body.loginCode).trim()) ||
      Math.floor(100000 + Math.random() * 900000).toString();
    const derivedPosPerms =
      Array.isArray(body.posPermissions) && body.posPermissions.length > 0
        ? body.posPermissions
        : mapCanonicalToPosPermissions([...rolePerms, ...grantedPermissions]);

    const newStaff = await (prisma.staffProfile as any).create({
      data: {
        userId: user.id,
        companyId,
        jobTitle: body.jobTitle,
        department: body.department,
        employmentStatus: body.employmentStatus || "ACTIVE",
        startDate: body.startDate ? new Date(body.startDate) : new Date(),
        loginCode: finalLoginCode,
        codeHash: hashPOSCode(finalLoginCode),
        roleId: resolvedRoleId,
        accessScope: body.accessScope || "COMPANY",
        assignedLocationIds: validatedLocationIds,
        grantedPermissions,
        revokedPermissions,
        posRole: body.posRole || "CASHIER",
        posPermissions: derivedPosPerms,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            profilePicture: true,
            role: true,
            status: true,
            isActive: true,
            lastLogin: true,
          },
        },
        role: { select: { id: true, name: true, permissions: true } },
      },
    });

    await invalidateUserAuthCache(user.id, companyId);
    await recordRbacAuditLog({
      companyId,
      actorUserId: context.user.id,
      actorName: context.user.name,
      actorEmail: context.user.email,
      targetUserId: user.id,
      targetStaffId: newStaff.id,
      targetRoleId: resolvedRoleId,
      action: "STAFF_CREATED",
      summary: `Created staff profile for ${user.name || user.email} (${body.jobTitle})`,
      afterState: {
        roleId: resolvedRoleId || null,
        accessScope: body.accessScope || "COMPANY",
        assignedLocationIds: validatedLocationIds,
        grantedPermissions,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:staff:*`);
      await cacheDel(`admin:staff:*`);
    } catch {}

    return formatResponse(true, formatStaffData(newStaff, true), "Staff created successfully", 201);
  } catch (err) {
    console.error("POST /api/admin/staff error:", err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export const GET = withApiHandler(getAllStaff, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["staff.view"], companyRecords: { roleId: "role" },
});

export const POST = withApiHandler(createStaff, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["staff.create"], companyRecords: { roleId: "role" },
});
