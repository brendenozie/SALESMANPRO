import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ROLES, UserStatus } from "@prisma/client";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const ALLOWED_STAFF_ROLES = new Set<string>([
  "ADMIN",
  "STAFF",
  "MODERATOR",
  "EDITORIAL_MANAGER",
  "EDITOR",
  "WRITER",
  "CONTRIBUTOR",
  "SOCIAL_MANAGER",
  "ANALYST",
]);

function normalizeStaffRole(role?: string): ROLES | undefined {
  if (!role) return undefined;
  const upper = role.toUpperCase();
  const aliasMap: Record<string, ROLES> = {
    ADMIN: ROLES.ADMIN,
    EDITOR: ROLES.EDITOR,
    CONTRIBUTOR: ROLES.CONTRIBUTOR,
    WRITER: ROLES.WRITER,
    MODERATOR: ROLES.MODERATOR,
    VIEWER: ROLES.USER,
  };
  if (aliasMap[upper]) return aliasMap[upper];
  if (ALLOWED_STAFF_ROLES.has(upper)) return upper as ROLES;
  return undefined;
}

function normalizeUserStatus(status?: string): UserStatus | undefined {
  if (!status) return undefined;
  const upper = status.toUpperCase();
  if (upper === "ACTIVE" || upper === "INACTIVE" || upper === "SUSPENDED") {
    return upper as UserStatus;
  }
  if (upper === "PENDING") return UserStatus.INACTIVE;
  return undefined;
}

// PUT /api/admin/users/[id]
async function handlePUT(request: Request, context: any) {
  try {
    const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
    const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const companyId = context.companyId;

    if (!id) {
      return formatResponse(false, null, "User ID is required", 400);
    }

    const existingUser = await prisma.user.findFirst({
      where: { id, companyId },
      select: { id: true, companyId: true },
    });
    if (!existingUser) {
      return formatResponse(false, null, "User not found in this store", 404);
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, email, role, status } = body;

    const updateData: any = {};
    if (typeof name === "string" && name.trim()) updateData.name = name.trim();
    if (typeof email === "string" && email.trim()) updateData.email = email.trim().toLowerCase();

    const mappedRole = normalizeStaffRole(role);
    if (mappedRole) updateData.role = mappedRole;

    const mappedStatus = normalizeUserStatus(status);
    if (mappedStatus) updateData.status = mappedStatus;

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        companyId: true,
        createdAt: true,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch (e) {}
    return formatResponse(true, updatedUser, "User updated successfully", 200);
  } catch (error: any) {
    console.error("Error updating user:", error);
    return formatResponse(false, null, "Failed to update user", 500);
  }
}

// DELETE /api/admin/users/[id]
async function handleDELETE(_request: Request, context: any) {
  try {
    const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
    const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const companyId = context.companyId;

    if (!id) {
      return formatResponse(false, null, "User ID is required", 400);
    }

    if (context.user?.id === id) {
      return formatResponse(false, null, "You cannot delete your own account", 400);
    }

    const existingUser = await prisma.user.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existingUser) {
      return formatResponse(false, null, "User not found in this store", 404);
    }

    await prisma.user.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${companyId}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch (e) {}
    return formatResponse(true, null, "User deleted successfully", 200);
  } catch (error: any) {
    console.error("Error deleting user:", error);
    return formatResponse(false, null, "Failed to delete user", 500);
  }
}

export const PUT = withApiHandler(handlePUT, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});
export const DELETE = withApiHandler(handleDELETE, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});
