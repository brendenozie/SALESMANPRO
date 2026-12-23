import { writableFields } from "@/lib/auth/tenantRecords";
import { z } from "zod";
import db from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const postSchema = z.object({
  entity: z.enum(["BLOCK", "ROOM"]),
  data: z.record(z.string(), z.any()),
});

const putSchema = z.object({
  entity: z.enum(["BLOCK", "ROOM"]),
  id: objectIdSchema,
  data: z.record(z.string(), z.any()),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, postSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { entity, data } = parsed.data;

      if (entity === "BLOCK") {
        const block = await db.hostelBlock.create({
          data: { ...writableFields("hostelBlock", data, ["propertyId"]), companyId } as any,
        });
        return formatResponse(true, block, "Block created successfully", 201);
      }

      if (entity === "ROOM") {
        if (!data.blockId) {
          return formatResponse(false, null, "blockId is required", 400);
        }
        const block = await db.hostelBlock.findFirst({
          where: { id: String(data.blockId), companyId },
          select: { id: true },
        });
        if (!block) {
          return formatResponse(false, null, "Block not found", 404);
        }

        const room = await db.hostelRoom.create({
          data: {
            blockId: String(data.blockId),
            ...(writableFields("hostelRoom", data) as any),
            capacity: parseInt(String(data.capacity), 10),
            floor: parseInt(String(data.floor), 10),
          },
        });
        return formatResponse(true, room, "Room created successfully", 201);
      }

      return formatResponse(false, null, "Unsupported entity", 400);
    } catch (error) {
      console.error("[HOSTEL_INFRA_POST_ERROR]", error);
      return formatResponse(false, null, "Internal Server Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"], companyRecords: { propertyId: "marketplaceListings" } }
);

export const PUT = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, putSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { entity, id, data } = parsed.data;

      if (entity === "BLOCK") {
        const existing = await db.hostelBlock.findFirst({
          where: { id, companyId },
          select: { id: true },
        });
        if (!existing) {
          return formatResponse(false, null, "Block not found", 404);
        }
        const safeData = writableFields("hostelBlock", data, ["propertyId"]);
        const updated = await db.hostelBlock.update({ where: { id }, data: safeData });
        return formatResponse(true, updated, "Block updated successfully", 200);
      }

      if (entity === "ROOM") {
        const existing = await db.hostelRoom.findFirst({
          where: { id, block: { companyId } },
          select: { id: true },
        });
        if (!existing) {
          return formatResponse(false, null, "Room not found", 404);
        }
        const updated = await db.hostelRoom.update({
          where: { id },
          data: {
            ...(writableFields("hostelRoom", data) as any),
            capacity: parseInt(String(data.capacity), 10),
            floor: parseInt(String(data.floor), 10),
          },
        });
        return formatResponse(true, updated, "Room updated successfully", 200);
      }

      return formatResponse(false, null, "Unsupported entity", 400);
    } catch (error) {
      console.error("[HOSTEL_INFRA_PUT_ERROR]", error);
      return formatResponse(false, null, "Internal Server Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"], companyRecords: { propertyId: "marketplaceListings" } }
);
