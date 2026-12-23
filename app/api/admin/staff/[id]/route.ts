import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getRbacAuditLogs, hasPermission, invalidateUserAuthCache, mapCanonicalToPosPermissions, normalizePermissions, recordRbacAuditLog, grantProblem, holdsEverything, loadStaffAccess, permissionsFrom, scopeProblem, staffActionProblem } from "@/lib/rbac";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateStaffSchema = z
  .object({
    name: z.string().trim().optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().optional(),
    profilePicture: z.string().trim().optional(),
    jobTitle: z.string().trim().optional(),
    department: z.string().trim().optional(),
    employmentStatus: z.enum(["ACTIVE", "ON_LEAVE", "TERMINATED"]).optional(),
    startDate: z.string().optional(),
    salary: z.union([z.number(), z.string()]).optional(),
    roleId: z.string().trim().nullable().optional(),
    accessScope: z
      .enum(["COMPANY", "ASSIGNED_STORES", "ASSIGNED_BRANCHES", "ASSIGNED_LOCATIONS", "OWN_RECORDS"])
      .optional(),
    assignedLocationIds: z.array(z.string()).optional(),
    grantedPermissions: z.array(z.string()).optional(),
    revokedPermissions: z.array(z.string()).optional(),
    posRole: z.string().trim().optional(),
    isPosActive: z.boolean().optional(),
    suspend: z.boolean().optional(),
    suspendedReason: z.string().trim().max(500).nullable().optional(),
    revokeSessions: z.boolean().optional(),
  })
  .passthrough();

function formatStaffDetail(staffMember: any) {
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
    roleName: staffMember.role?.name || staffMember.posRole || "STAFF",
    rolePermissions: normalizePermissions(staffMember.role?.permissions),
    accessScope: staffMember.accessScope || "COMPANY",
    assignedLocationIds: Array.isArray(staffMember.assignedLocationIds) ? staffMember.assignedLocationIds : [],
    grantedPermissions: Array.isArray(staffMember.grantedPermissions) ? staffMember.grantedPermissions : [],
    revokedPermissions: Array.isArray(staffMember.revokedPermissions) ? staffMember.revokedPermissions : [],
    posRole: staffMember.posRole || "CASHIER",
    isPosActive: staffMember.isPosActive !== false,
    startDate: staffMember.startDate ? new Date(staffMember.startDate).toLocaleDateString() : "N/A",
    createdAt: staffMember.createdAt ? new Date(staffMember.createdAt).toLocaleDateString() : "N/A",
  };
}

async function getStaff(_req: Request, context: any) {
  const id = context?.params?.id || (context?.params && (await context.params)?.id);
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Unauthorized tenant scope", 403);

  try {
    const cacheKey = buildTenantCacheKey(companyId, "staff", { id });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch { }

    const staffMember = await (prisma.staffProfile as any).findFirst({
      where: { id, companyId },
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
        role: { select: { id: true, name: true, permissions: true, isActive: true } },
      },
    });

    if (!staffMember) return formatResponse(false, null, "Staff member not found", 404);

    const auditHistory = await getRbacAuditLogs(companyId, { targetStaffId: id, limit: 20 });
    const formatted = { ...formatStaffDetail(staffMember), auditHistory };

    try {
      await cacheSet(cacheKey, formatted, 30);
    } catch { }

    return formatResponse(true, formatted, "Staff fetched successfully", 200);
  } catch (err) {
    console.error(`GET staff/${id} error:`, err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

async function updateStaff(req: Request, context: any) {
  const id = context?.params?.id || (context?.params && (await context.params)?.id);
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Unauthorized tenant scope", 403);

  const parsed_body = await parseJsonBody(req, updateStaffSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data;

  // Guard privileged RBAC changes behind `staff.assign_roles`
  const isChangingAccess =
    body.roleId !== undefined ||
    body.grantedPermissions !== undefined ||
    body.revokedPermissions !== undefined ||
    body.accessScope !== undefined ||
    body.assignedLocationIds !== undefined;

  if (isChangingAccess && !hasPermission(context.authContext, "staff.assign_roles")) {
    return formatResponse(
      false,
      null,
      "Forbidden: Missing required permission (staff.assign_roles) to modify roles, permissions, or store scope",
      403,
    );
  }

  // Guard salary edits behind `payroll.manage`
  if (body.salary !== undefined && !hasPermission(context.authContext, "payroll.manage")) {
    return formatResponse(false, null, "Forbidden: Missing required permission (payroll.manage)", 403);
  }

  try {
    const existingStaff = await (prisma.staffProfile as any).findFirst({
      where: { id, companyId },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true, status: true, authVersion: true } },
        role: { select: { id: true, name: true, permissions: true } },
      },
    });
    if (!existingStaff) return formatResponse(false, null, "Staff member not found", 404);

    // Validate new roleId belongs to this company
    const targetUserId = existingStaff.userId;
    const changesEmail = Boolean(body.email) && body.email!.toLowerCase() !== existingStaff.user?.email;
    const changesStatus = [body.suspend, body.employmentStatus, body.salary, body.revokeSessions].some((v) => v !== undefined);
    const personProblem =
      (await staffActionProblem(context.authContext, companyId, targetUserId, "edit")) ||
      (changesEmail && (await staffActionProblem(context.authContext, companyId, targetUserId, "account"))) ||
      (changesStatus && (await staffActionProblem(context.authContext, companyId, targetUserId, "status"))) ||
      (isChangingAccess && targetUserId === context.user.id && !holdsEverything(context.authContext) && "You cannot change your own access");
    if (personProblem) return formatResponse(false, null, personProblem, 403);

    let nextRolePerms = normalizePermissions(existingStaff.role?.permissions);
    if (body.roleId !== undefined && body.roleId !== null && body.roleId !== "") {
      if (!isValidObjectId(body.roleId)) {
        return formatResponse(false, null, "Invalid roleId format", 400);
      }
      const roleRec = await prisma.role.findFirst({
        where: { id: body.roleId, companyId },
        select: { id: true, permissions: true },
      });
      if (!roleRec) {
        return formatResponse(false, null, "Role not found in this company", 404);
      }
      nextRolePerms = normalizePermissions(roleRec.permissions);
    } else if (body.roleId === null || body.roleId === "") {
      nextRolePerms = [];
    }

    // Validate assignedLocationIds
    let validatedLocationIds: string[] | undefined;
    if (body.assignedLocationIds !== undefined) {
      const validLocs = await prisma.companyLocation.findMany({
        where: { companyId, id: { in: body.assignedLocationIds.filter(isValidObjectId) } },
        select: { id: true },
      });
      validatedLocationIds = validLocs.map((l) => l.id);
    }

    const grantedPermissions =
      body.grantedPermissions !== undefined ? normalizePermissions(body.grantedPermissions) : undefined;
    const revokedPermissions =
      body.revokedPermissions !== undefined ? normalizePermissions(body.revokedPermissions) : undefined;

    // Job title and POS role also decide rights when no role is assigned, so compare the outcome.
    const current = targetUserId ? await loadStaffAccess(companyId, targetUserId) : null;
    if (current) {
      const next = {
        ...current,
        rolePermissions: body.roleId === undefined ? current.rolePermissions : body.roleId ? nextRolePerms : null,
        grantedPermissions: grantedPermissions ?? current.grantedPermissions,
        revokedPermissions: revokedPermissions ?? current.revokedPermissions,
        posRole: body.posRole ?? current.posRole,
        jobTitle: body.jobTitle ?? current.jobTitle,
      };
      const accessProblem =
        grantProblem(context.authContext, permissionsFrom(next), permissionsFrom(current)) ||
        (isChangingAccess && scopeProblem(context.authContext, body.accessScope, body.assignedLocationIds));
      if (accessProblem) return formatResponse(false, null, accessProblem, 403);
    }

    const shouldBumpAuthVersion =
      Boolean(body.revokeSessions) ||
      body.suspend === true ||
      body.employmentStatus === "TERMINATED" ||
      isChangingAccess;

    // Sync User record
    if (existingStaff.userId) {
      const userUpdate: Record<string, any> = {};
      if (body.name) userUpdate.name = body.name;
      if (body.email) userUpdate.email = body.email.toLowerCase();
      if (body.phone !== undefined) userUpdate.phone = body.phone;
      if (body.profilePicture !== undefined) userUpdate.profilePicture = body.profilePicture;

      if (body.suspend === true) {
        userUpdate.status = "SUSPENDED";
        userUpdate.isActive = false;
      } else if (body.suspend === false || body.employmentStatus === "ACTIVE") {
        userUpdate.status = "ACTIVE";
        userUpdate.isActive = true;
      }
      if (body.employmentStatus === "TERMINATED") {
        userUpdate.status = "INACTIVE";
        userUpdate.isActive = false;
      }
      if (shouldBumpAuthVersion) {
        userUpdate.authVersion = { increment: 1 };
      }

      if (Object.keys(userUpdate).length > 0) {
        await (prisma.user as any).update({
          where: { id: existingStaff.userId },
          data: userUpdate,
        });
      }
    }

    const staffUpdate: Record<string, any> = {};
    if (body.jobTitle !== undefined) staffUpdate.jobTitle = body.jobTitle;
    if (body.department !== undefined) staffUpdate.department = body.department;
    if (body.employmentStatus !== undefined) staffUpdate.employmentStatus = body.employmentStatus;
    if (body.startDate) staffUpdate.startDate = new Date(body.startDate);
    if (body.salary !== undefined) staffUpdate.salary = parseFloat(String(body.salary));
    if (body.roleId !== undefined) staffUpdate.roleId = body.roleId || null;
    if (body.accessScope !== undefined) staffUpdate.accessScope = body.accessScope;
    if (validatedLocationIds !== undefined) staffUpdate.assignedLocationIds = validatedLocationIds;
    if (grantedPermissions !== undefined) staffUpdate.grantedPermissions = grantedPermissions;
    if (revokedPermissions !== undefined) staffUpdate.revokedPermissions = revokedPermissions;
    if (body.posRole !== undefined) staffUpdate.posRole = body.posRole;
    if (body.isPosActive !== undefined) staffUpdate.isPosActive = body.isPosActive;
    if (Array.isArray(body.qualifiedServiceIds)) {
      const prevPerms =
        existingStaff.permissions && typeof existingStaff.permissions === "object"
          ? { ...(existingStaff.permissions as Record<string, any>) }
          : {};
      prevPerms.qualifiedServiceIds = body.qualifiedServiceIds.filter(
        (id: any) => typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id),
      );
      staffUpdate.permissions = prevPerms;
    }

    if (body.suspend === true) {
      staffUpdate.suspendedAt = new Date();
      staffUpdate.suspendedReason = body.suspendedReason || "Suspended by administrator";
      staffUpdate.isPosActive = false;
    } else if (body.suspend === false) {
      staffUpdate.suspendedAt = null;
      staffUpdate.suspendedReason = null;
    }

    if (isChangingAccess) {
      const merged = [
        ...nextRolePerms,
        ...(grantedPermissions ?? existingStaff.grantedPermissions ?? []),
      ];
      staffUpdate.posPermissions = mapCanonicalToPosPermissions(merged);
    }

    const updatedStaff = await (prisma.staffProfile as any).update({
      where: { id },
      data: staffUpdate,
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

    if (existingStaff.userId) {
      await invalidateUserAuthCache(existingStaff.userId, companyId);
    }

    // Record RBAC audit trail
    const action = body.revokeSessions
      ? "STAFF_SESSIONS_REVOKED"
      : body.suspend === true
        ? "STAFF_SUSPENDED"
        : body.suspend === false
          ? "STAFF_REACTIVATED"
          : body.employmentStatus === "TERMINATED"
            ? "STAFF_TERMINATED"
            : body.roleId !== undefined
              ? "STAFF_ASSIGNED_ROLE"
              : body.assignedLocationIds !== undefined || body.accessScope !== undefined
                ? "STAFF_STORES_UPDATED"
                : "STAFF_PERMISSIONS_UPDATED";

    await recordRbacAuditLog({
      companyId,
      actorUserId: context.user.id,
      actorName: context.user.name,
      actorEmail: context.user.email,
      targetUserId: existingStaff.userId,
      targetStaffId: id,
      targetRoleId: updatedStaff.roleId,
      action,
      summary: `Updated staff ${updatedStaff.user?.name || id} (${action})`,
      beforeState: {
        roleId: existingStaff.roleId,
        accessScope: existingStaff.accessScope,
        assignedLocationIds: existingStaff.assignedLocationIds,
        grantedPermissions: existingStaff.grantedPermissions,
        revokedPermissions: existingStaff.revokedPermissions,
        employmentStatus: existingStaff.employmentStatus,
        suspendedAt: existingStaff.suspendedAt,
      },
      afterState: {
        roleId: updatedStaff.roleId,
        accessScope: updatedStaff.accessScope,
        assignedLocationIds: updatedStaff.assignedLocationIds,
        grantedPermissions: updatedStaff.grantedPermissions,
        revokedPermissions: updatedStaff.revokedPermissions,
        employmentStatus: updatedStaff.employmentStatus,
        suspendedAt: updatedStaff.suspendedAt,
      },
    });

    try {
      await cacheDel(`tenant:${existingStaff.companyId}:staff:*`);
      await cacheDel(`admin:staff:*`);
    } catch { }
    return formatResponse(true, formatStaffDetail(updatedStaff), "Staff updated successfully", 200);
  } catch (err) {
    console.error(`PUT staff/${id} error:`, err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

async function deleteStaff(_req: Request, context: any) {
  const id = context?.params?.id || (context?.params && (await context.params)?.id);
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Unauthorized tenant scope", 403);

  try {
    const existingStaff = await prisma.staffProfile.findFirst({
      where: { id, companyId },
      select: { userId: true, companyId: true, jobTitle: true },
    });
    if (!existingStaff) return formatResponse(false, null, "Staff member not found", 404);
    const problem = await staffActionProblem(context.authContext, companyId, existingStaff.userId, "status");
    if (problem) return formatResponse(false, null, problem, 403);

    if (existingStaff.userId) {
      await prisma.staffPerformanceReview.deleteMany({ where: { employeeId: existingStaff.userId } });
      await (prisma.user as any)
        .update({
          where: { id: existingStaff.userId },
          data: { isActive: false, status: "INACTIVE", authVersion: { increment: 1 } },
        })
        .catch(() => { });
      await invalidateUserAuthCache(existingStaff.userId, companyId);
    }
    // Payroll already run for them must stay on record, so the profile is closed instead of removed.
    const keepRecord = (await prisma.payrollRecord.count({ where: { staffId: id } })) > 0;
    if (keepRecord) {
      await prisma.staffProfile.update({ where: { id }, data: { employmentStatus: "TERMINATED", isPosActive: false } });
    } else {
      if (existingStaff.userId) {
        const theirs = { userId: existingStaff.userId, companyId };
        await prisma.staffLeave.deleteMany({ where: theirs });
        await prisma.staffAttendanceRecord.deleteMany({ where: theirs });
        await prisma.staffPayroll.deleteMany({ where: theirs });
      }
      await prisma.salaryHistory.deleteMany({ where: { staffProfileId: id } });
      await prisma.staffProfile.delete({ where: { id } });
    }

    await recordRbacAuditLog({
      companyId,
      actorUserId: context.user.id,
      actorName: context.user.name,
      actorEmail: context.user.email,
      targetUserId: existingStaff.userId,
      targetStaffId: id,
      action: "STAFF_TERMINATED",
      summary: `Deleted staff profile ${id} (${existingStaff.jobTitle})`,
    });

    try {
      await cacheDel(`tenant:${existingStaff.companyId}:staff:*`);
      await cacheDel(`admin:staff:*`);
    } catch { }

    return formatResponse(
      true,
      null,
      keepRecord ? "Staff member removed. Their payroll history is kept." : "Staff member deleted successfully",
      200,
    );
  } catch (err) {
    console.error(`DELETE staff/${id} error:`, err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export const GET = withApiHandler(getStaff, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["staff.view"], companyRecords: { roleId: "role" },
});
export const PUT = withApiHandler(updateStaff, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["staff.edit", "staff.assign_roles"], companyRecords: { roleId: "role" },
});
export const DELETE = withApiHandler(deleteStaff, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["staff.delete"], companyRecords: { roleId: "role" },
});
