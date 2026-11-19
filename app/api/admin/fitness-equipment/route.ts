import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { listEquipment, createEquipment } from "@/server/services/fitnessService";
import { EquipmentCondition, EquipmentStatus } from "@prisma/client";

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
      const locationId = searchParams.get("locationId") || undefined;
      const status = (searchParams.get("status") as EquipmentStatus) || undefined;
      const category = searchParams.get("category") || undefined;

      const equipment = await listEquipment(companyId, { locationId, status, category });

      return formatResponse(true, equipment, "Equipment fetched successfully", 200);
    },
    { requireAuth: true, requireTenant: true }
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
  if (!body.name || !body.category) {
    return formatResponse(false, null, "Name and category are required", 400);
  }

    const newEquipment = await createEquipment(companyId, {
      name: body.name,
      category: body.category,
      locationId: body.locationId,
      roomOrArea: body.roomOrArea,
      serialNumber: body.serialNumber,
      purchaseDate: body.purchaseDate,
      purchaseCost: body.purchaseCost ? parseFloat(body.purchaseCost) : undefined,
      condition: body.condition as EquipmentCondition,
      status: body.status as EquipmentStatus,
      notes: body.notes,
      imageUrl: body.imageUrl,
    });

  return formatResponse(true, newEquipment, "Equipment created successfully", 201);
},
  { requireAuth: true, requireTenant: true }
);
