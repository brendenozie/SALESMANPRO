import { NextRequest } from "next/server";
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateRoleSchema = z.object({
  name: z.string().trim().min(1).optional(),
  permissions: z.array(z.string()).optional(),
});

export const PATCH = withApiHandler(
  async (req: NextRequest, context, routeContext: RouteParams) => {
    try {
      const { id } = await routeContext.params;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid role ID", 400);
      }

      const parsed = await parseJsonBody(req, updateRoleSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { name, permissions } = parsed.data;
      const companyId = context.companyId!;

      const existing = await prisma.role.findFirst({
        where: { id, companyId },
      });
      if (!existing) {
        return formatResponse(false, null, "Role not found", 404);
      }

      const updatedRole = await prisma.role.update({
        where: { id },
        data: {
          ...(name && { name }),
          ...(permissions && { permissions }),
        },
      });

      try {
        await cacheDel(`tenant:${existing.companyId}:roles:*`);
        await cacheDel(`admin:roles:*`);
      } catch (e) {}

      return formatResponse(true, updatedRole, "Role updated successfully", 200);
    } catch (error: any) {
      console.error("[ROLE_PATCH_ERROR]", error);
      return formatResponse(false, null, "Failed to update role", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, context, routeContext: RouteParams) => {
    try {
      const { id } = await routeContext.params;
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

      await prisma.role.delete({ where: { id } });

      try {
        await cacheDel(`tenant:${existing.companyId}:roles:*`);
        await cacheDel(`admin:roles:*`);
      } catch (e) {}

      return formatResponse(true, null, "Role deleted successfully", 200);
    } catch (error: any) {
      console.error("[ROLE_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete role", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
