import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { recordMaintenance } from "@/server/services/fitnessService";
import { MaintenanceStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  export const GET = withApiHandler(
    async (request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const { searchParams } = new URL(request.url);
      const equipmentId = searchParams.get("equipmentId");

      const where: any = { companyId };
      if (equipmentId) where.equipmentId = equipmentId;

      const logs = await prisma.equipmentMaintenance.findMany({
        take: 200,
        where,
        include: {
          equipment: { select: { id: true, name: true, category: true, roomOrArea: true } },
        },
        orderBy: { maintenanceDate: "desc" },
      });

      return formatResponse(true, logs, "Maintenance logs fetched successfully", 200);
    },
    { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
  );

export const POST = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }

      const parsed_body = await parseJsonBody(request, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      if (!body.equipmentId || !body.title) {
        return formatResponse(false, null, "equipmentId and title are required", 400);
      }

      const equipment = await prisma.equipment.findFirst({
        where: { id: body.equipmentId, companyId },
        select: { id: true },
      });
      if (!equipment) {
        return formatResponse(false, null, "Equipment not found for this company", 404);
      }

      const log = await recordMaintenance(companyId, {
        equipmentId: body.equipmentId,
        title: body.title,
        description: body.description,
        status: body.status as MaintenanceStatus,
        technicianName: body.technicianName,
        vendorName: body.vendorName,
        cost: body.cost ? parseFloat(body.cost) : undefined,
        maintenanceDate: body.maintenanceDate,
        nextScheduledDate: body.nextScheduledDate,
        notes: body.notes,
      });

    return formatResponse(true, log, "Maintenance recorded successfully", 201);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
