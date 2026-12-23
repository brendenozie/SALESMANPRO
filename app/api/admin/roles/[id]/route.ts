import { NextRequest } from "next/server";
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { invalidateUserAuthCache, normalizePermissions, recordRbacAuditLog, grantProblem } from "@/lib/rbac";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateRoleSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  permissions: z.any().optional(),
  isActive: z.boolean().optional(),
});

async function invalidateRoleAssigneesCache(roleId: string, companyId: string) {
  const [staffMembers, userRoles] = await Promise.all([
    (prisma.staffProfile as any).findMany({
      where: { roleId, companyId },
      select: { userId: true },
    }),
    prisma.userRole.findMany({
      where: { roleId },
      select: { userId: true },
    }),
  ]);

  const userIds = new Set<string>();
  for (const s of staffMembers) if (s.userId) userIds.add(s.userId);
  for (const ur of userRoles) if (ur.userId) userIds.add(ur.userId);

  await Promise.all(Array.from(userIds).map((uid) => invalidateUserAuthCache(uid, companyId)));
}

export const PATCH = withApiHandler(
  async (req: NextRequest, context, routeContext: RouteParams) => {
    try {
      const { id } = await (routeContext?.params || context.params);
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid role ID", 400);
      }

      const parsed = await parseJsonBody(req, updateRoleSchema);
      if (!parsed.success) return parsed.response;

      const { name, description, permissions, isActive } = parsed.data;
      const companyId = context.companyId!;

      const existing = await prisma.role.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        return formatResponse(false, null, "Role not found", 404);
      }

      const normalizedPerms =
        permissions !== undefined ? normalizePermissions(permissions) : undefined;

      const problem = grantProblem(context.authContext, [...normalizePermissions(existing.permissions), ...(normalizedPerms || [])]);
      if (problem) return formatResponse(false, null, problem, 403);

      const updatedRole = await (prisma.role as any).update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(description !== undefined && { description }),
          ...(normalizedPerms !== undefined && { permissions: normalizedPerms }),
          ...(isActive !== undefined && { isActive }),
        },
      });

      // Immediately reflect role changes across all assigned staff sessions
      await invalidateRoleAssigneesCache(id, companyId);

      await recordRbacAuditLog({
        companyId,
        actorUserId: context.user!.id,
        actorName: context.user!.name,
        actorEmail: context.user!.email,
        targetRoleId: id,
        action:
          isActive === false
            ? "ROLE_DEACTIVATED"
            : isActive === true
              ? "ROLE_REACTIVATED"
              : "ROLE_UPDATED",
        summary: `Updated role "${updatedRole.name}"`,
        beforeState: {
          name: existing.name,
          permissions: normalizePermissions(existing.permissions),
          isActive: (existing as any).isActive,
        },
        afterState: {
          name: updatedRole.name,
          permissions: normalizePermissions(updatedRole.permissions),
          isActive: updatedRole.isActive,
        },
      });

      try {
        await cacheDel(`tenant:${existing.companyId}:roles:*`);
        await cacheDel(`admin:roles:*`);
      } catch { }

      return formatResponse(
        true,
        { ...updatedRole, permissions: normalizePermissions(updatedRole.permissions) },
        "Role updated successfully",
        200,
      );
    } catch (error: any) {
      console.error("[ROLE_PATCH_ERROR]", error);
      return formatResponse(false, null, "Failed to update role", 500);
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["roles.manage"],
  },
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, context, routeContext: RouteParams) => {
    try {
      const { id } = await (routeContext?.params || context.params);
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid role ID", 400);
      }

      const companyId = context.companyId!;
      const existing = await prisma.role.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        return formatResponse(false, null, "Role not found", 404);
      }

      const problem = grantProblem(context.authContext, normalizePermissions(existing.permissions));
      if (problem) return formatResponse(false, null, problem, 403);

      await invalidateRoleAssigneesCache(id, companyId);
      await (prisma.staffProfile as any).updateMany({
        where: { roleId: id, companyId },
        data: { roleId: null },
      });
      await prisma.userRole.deleteMany({ where: { roleId: id } });
      await prisma.role.delete({ where: { id } });

      await recordRbacAuditLog({
        companyId,
        actorUserId: context.user!.id,
        actorName: context.user!.name,
        actorEmail: context.user!.email,
        targetRoleId: id,
        action: "ROLE_DELETED",
        summary: `Deleted role "${existing.name}"`,
        beforeState: { name: existing.name, permissions: normalizePermissions(existing.permissions) },
      });

      try {
        await cacheDel(`tenant:${existing.companyId}:roles:*`);
        await cacheDel(`admin:roles:*`);
      } catch { }

      return formatResponse(true, null, "Role deleted successfully", 200);
    } catch (error: any) {
      console.error("[ROLE_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete role", 500);
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["roles.manage"],
  },
);
