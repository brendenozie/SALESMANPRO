import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function getRooms(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const { searchParams } = new URL(req.url);
    const blockId = searchParams.get("blockId");

    if (!blockId || !isValidObjectId(blockId)) {
      return formatResponse(false, null, "Valid blockId is required", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "rooms", { blockId });
    try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const block = await prisma.hostelBlock.findFirst({
        where: { id: blockId, companyId },
        select: { id: true },
      });
      if (!block) {
        return formatResponse(false, null, "Block not found", 404);
      }

      const rooms = await prisma.hostelRoom.findMany({
      where: { blockId, block: { companyId } },
      take: 200,
      include: {
        block: true,
          allocations: { where: { status: "ACTIVE" } },
        maintenanceRequests: { where: { status: "PENDING" } },
      },
    });

    const transformedRooms = rooms.map((room) => ({
      id: room.id,
      roomNumber: room.roomNumber,
      type: room.type,
      floor: room.floor,
      capacity: room.capacity,
      occupancy: room.allocations.length,
      max: room.capacity,
      wing: room.block.name,
      status:
        room.allocations.length >= room.capacity
          ? "Full"
          : room.allocations.length > 0
            ? "Partial"
            : "Available",
      rentPerMonth: room.rentPerMonth,
      isAvailable: room.isAvailable,
      listingId: room.listingId,
      hasMaintenance: room.maintenanceRequests.length > 0,
    }));

    try {
      await cacheSet(cacheKey, transformedRooms, 60);
    } catch (e) {
      console.error("Error caching rooms data:", e);
    }

  return formatResponse(true, transformedRooms, "Rooms retrieved successfully", 200);
}

  async function createRoom(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { blockId, roomNumber, capacity, type, floor, rentPerMonth } = body;
      if (rentPerMonth !== undefined && !(Number(rentPerMonth) >= 0)) return formatResponse(false, null, "Enter a valid monthly rent", 400);

        if (!blockId || !isValidObjectId(blockId) || !roomNumber || !capacity || !type) {
          return formatResponse(false, null, "Missing required fields", 400);
        }

        const block = await prisma.hostelBlock.findFirst({
          where: { id: blockId, companyId },
          select: { id: true },
        });
        if (!block) {
          return formatResponse(false, null, "Block not found for this tenant", 404);
        }

        const newRoom = await prisma.hostelRoom.create({
          data: {
            blockId,
            roomNumber,
            capacity: parseInt(capacity),
            type,
            rentPerMonth: Number(rentPerMonth) || 0,
            floor: floor ? parseInt(floor) : null,
          },
        });


        try {
          await cacheDel(`tenant:${companyId}:rooms:*`);
          await cacheDel(`tenant:${companyId}:blocks:*`);
          await cacheDel(`admin:rooms:*`);
        } catch (e) { }

        return formatResponse(true, newRoom, "Room created successfully", 201);
      } catch (error: any) {
          if (error.code === "P2002") {
            return formatResponse(false, null, "Room number already exists in this block", 409);
          }
          return formatResponse(false, null, "Failed to create room", 500);
        }
      }

      const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
      export const GET = withApiHandler(getRooms, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
      export const POST = withApiHandler(createRoom, { ...handlerOptions, requiredPermissions: ["property.manage"] });
