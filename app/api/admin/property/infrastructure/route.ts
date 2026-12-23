import { writableFields } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import db from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function postInfrastructure(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const { entity, data } = parsedBody.data as any;


      if (entity === "BLOCK") {
        const block = await db.hostelBlock.create({
          data: { ...writableFields("hostelBlock", data, ["propertyId"]), companyId } as any,
        });
        try {
          await cacheDel(`tenant:${companyId}:blocks:*`);
        } catch (e) { }
        return formatResponse(true, block, "Block created successfully", 201);
      }


      if (entity === "ROOM") {
      if(!data?.blockId || !isValidObjectId(data.blockId)) {
            return formatResponse(false, null, "Valid blockId is required", 400);
      }
      const block = await db.hostelBlock.findFirst({
        where: { id: data.blockId, companyId },
        select: { id: true },
      });
      if (!block) {
        return formatResponse(false, null, "Block not found for this tenant", 404);
      }

      const room = await db.hostelRoom.create({
        data: {
          blockId: String(data.blockId),
          ...(writableFields("hostelRoom", data) as any),
          capacity: parseInt(data.capacity),
          floor: data.floor !== undefined && data.floor !== null ? parseInt(data.floor) : null,
        },
      });
      try {
        await cacheDel(`tenant:${companyId}:rooms:*`);
        await cacheDel(`tenant:${companyId}:blocks:*`);
      } catch (e) { }
      return formatResponse(true, room, "Room created successfully", 201);
    }

    return formatResponse(false, null, "Unsupported entity type", 400);
  } catch (error: any) {
    return formatResponse(false, null, "Internal Server Error", 500);
  }
}

  async function putInfrastructure(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const { entity, id, data } = parsedBody.data as any;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Valid entity ID is required", 400);
      }

      if (entity === "BLOCK") {
        const existing = await db.hostelBlock.findFirst({
          where: { id, companyId },
          select: { id: true },
        });
        if (!existing) return formatResponse(false, null, "Block not found", 404);

        const safeData = writableFields("hostelBlock", data, ["propertyId"]);
        const updated = await db.hostelBlock.update({ where: { id }, data: safeData });
        try {
          await cacheDel(`tenant:${companyId}:blocks:*`);
        } catch (e) { }
        return formatResponse(true, updated, "Block updated successfully", 200);
      }

      if (entity === "ROOM") {
      const existing = await db.hostelRoom.findFirst({
            where: { id, block: { companyId } },
            select: { id: true },
          });
          if(!existing) return formatResponse(false, null, "Room not found", 404);

          const updated = await db.hostelRoom.update({
            where: { id },
            data: {
              ...(writableFields("hostelRoom", data) as any),
              ...(data?.capacity !== undefined && { capacity: parseInt(data.capacity) }),
              ...(data?.floor !== undefined && { floor: parseInt(data.floor) }),
            },
          });
          try {
            await cacheDel(`tenant:${companyId}:rooms:*`);
          } catch(e) { }
      return formatResponse(true, updated, "Room updated successfully", 200);
        }

    return formatResponse(false, null, "Unsupported entity type", 400);
      } catch (error: any) {
        return formatResponse(false, null, "Internal Server Error", 500);
      }
    }

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
    export const POST = withApiHandler(postInfrastructure, { ...handlerOptions, requiredPermissions: ["property.manage"], companyRecords: { propertyId: "marketplaceListings" } });
    export const PUT = withApiHandler(putInfrastructure, { ...handlerOptions, requiredPermissions: ["property.manage"], companyRecords: { propertyId: "marketplaceListings" } });
