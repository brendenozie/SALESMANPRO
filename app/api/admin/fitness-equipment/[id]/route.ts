import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { updateEquipment } from "@/server/services/fitnessService";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  export const GET = withApiHandler(
    async (_request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

            const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
            const item = await prisma.equipment.findFirst({
              where: { id, companyId },
              include: {
                location: { select: { id: true, name: true } },
                maintenanceLogs: {
                  orderBy: { maintenanceDate: "desc" },
                },
              },
    });

  if (!item) {
    return formatResponse(false, null, "Equipment not found", 404);
  }

return formatResponse(true, item, "Equipment retrieved", 200);
  },
{ requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
);

  export const PUT = withApiHandler(
    async (request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
      const parsed_body = await parseJsonBody(request, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      try {
        const updated = await updateEquipment(id, companyId, body);
        return formatResponse(true, updated, "Equipment updated successfully", 200);
      } catch (err: any) {
        return formatResponse(false, null, err?.message || "Equipment not found", 404);
      }
    },
    { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
  );

  export const DELETE = withApiHandler(
    async (_request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const existing = await prisma.equipment.findFirst({
    where: { id, companyId },
    select: { id: true },
  });

    if (!existing) {
      return formatResponse(false, null, "Equipment not found", 404);
    }

    await prisma.equipment.delete({
      where: { id },
    });

  return formatResponse(true, { id }, "Equipment deleted successfully", 200);
},
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
