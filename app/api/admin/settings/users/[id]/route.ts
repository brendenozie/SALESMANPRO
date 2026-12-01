import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    email: z.string().trim().email().optional(),
    role: z.string().trim().optional(),
    status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  })
  .passthrough();

const PRIVILEGED_PLATFORM_ROLES = new Set(["SUPER_ADMIN", "GHUBA_ADMIN"]);

// PUT /api/admin/settings/users/[id] - Update user
async function updateUser(req: Request, context: any) {
  const { id } = context.params;
  if (!id || !isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const actorRole = String(context.user?.role || "").toUpperCase();
  const isSuperAdmin = actorRole === "SUPER_ADMIN";

  try {
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        companyId: true,
        staffProfile: { select: { companyId: true } },
      },
    });

    if (!targetUser) {
      return formatResponse(false, null, "User not found", 404);
    }

    if (!isSuperAdmin) {
      const targetCompanyId = targetUser.staffProfile?.companyId || targetUser.companyId;
      if (!context.companyId || targetCompanyId !== context.companyId) {
        return formatResponse(false, null, "Access denied: User does not belong to your company", 403);
      }
      if (PRIVILEGED_PLATFORM_ROLES.has(String(targetUser.role || "").toUpperCase())) {
        return formatResponse(false, null, "Access denied: Cannot modify a platform administrator", 403);
      }
    }

    const parsedBody = await parseJsonBody(req, updateUserSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { name, email, role, status } = parsedBody.data as any;

    if (role !== undefined && !isSuperAdmin) {
      if (PRIVILEGED_PLATFORM_ROLES.has(String(role).toUpperCase())) {
        return formatResponse(false, null, "Access denied: Cannot assign platform administrator roles", 403);
      }
    }

    const updateData: Record<string, any> = {};
    if (name !== undefined) updateData.name = name;
    if (email !== undefined) updateData.email = email;
    if (role !== undefined) updateData.role = role;
    if (status !== undefined) {
      updateData.status = status;
      updateData.isActive = status === "ACTIVE";
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        isActive: true,
        companyId: true,
      },
    });

    try {
      await cacheDel(`tenant:${context.companyId || id}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch { }
    return formatResponse(true, updatedUser, "User updated successfully", 200);
  } catch (error: any) {
    console.error("Failed to update user:", error);
    return formatResponse(false, null, "Failed to update user", 500);
  }
}

// DELETE /api/admin/settings/users/[id] - Delete user
async function deleteUser(_req: Request, context: any) {
  const { id } = context.params;
  if (!id || !isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const actorRole = String(context.user?.role || "").toUpperCase();
  const isSuperAdmin = actorRole === "SUPER_ADMIN";

  try {
    if (context.user?.id === id) {
      return formatResponse(false, null, "Cannot delete your own account from this endpoint", 400);
    }

    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        companyId: true,
        staffProfile: { select: { companyId: true } },
      },
    });

    if (!targetUser) {
      return formatResponse(false, null, "User not found", 404);
    }

    if (!isSuperAdmin) {
      const targetCompanyId = targetUser.staffProfile?.companyId || targetUser.companyId;
      if (!context.companyId || targetCompanyId !== context.companyId) {
        return formatResponse(false, null, "Access denied: User does not belong to your company", 403);
      }
      if (PRIVILEGED_PLATFORM_ROLES.has(String(targetUser.role || "").toUpperCase())) {
        return formatResponse(false, null, "Access denied: Cannot delete a platform administrator", 403);
      }
    }

    await prisma.user.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${context.companyId || id}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch { }
    return formatResponse(true, null, "User deleted successfully", 200);
  } catch (error: any) {
    console.error("Failed to delete user:", error);
    return formatResponse(false, null, "Failed to delete user", 500);
  }
}

export const PUT = withApiHandler(updateUser, {
  requireAuth: true,
  requireTenant: true,
  allowedRoles: ["ADMIN", "SUPER_ADMIN"],
});
export const DELETE = withApiHandler(deleteUser, {
  requireAuth: true,
  requireTenant: true,
  allowedRoles: ["ADMIN", "SUPER_ADMIN"],
});
