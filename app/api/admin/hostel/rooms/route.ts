import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createRoomSchema = z.object({
  blockId: objectIdSchema,
  roomNumber: z.string().trim().min(1, "Room number is required"),
  capacity: z.coerce.number().int().min(1).max(100),
  type: z.string().trim().min(1, "Room type is required"),
  floor: z.coerce.number().int().optional(),
});

export const GET = withApiHandler(
  async (req: Request, context) => {
    const companyId = context.companyId;
    const { searchParams } = new URL(req.url);
    const blockId = searchParams.get("blockId");

    if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);
    if (!blockId) return formatResponse(false, null, "Missing blockId", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "rooms", { blockId });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const rooms = await prisma.hostelRoom.findMany({
        where: {
          block: { id: blockId, companyId },
        },
        include: {
          block: { select: { name: true } },
          allocations: {
            where: { status: "ACTIVE" },
            select: { id: true },
          },
          maintenanceRequests: {
            where: { status: "PENDING" },
            select: { id: true },
          },
        },
        take: 200,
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
        amenities: ["Wi-Fi", "AC"],
        hasMaintenance: room.maintenanceRequests.length > 0,
      }));

      try {
        await cacheSet(cacheKey, transformedRooms, 60);
      } catch (e) {
        console.error("Error caching rooms data:", e);
      }

      return formatResponse(true, transformedRooms, "Rooms retrieved successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch rooms", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

      const parsed = await parseJsonBody(req, createRoomSchema);
      if (!parsed.success) return parsed.response;

      const { blockId, roomNumber, capacity, type, floor } = parsed.data;

      const block = await prisma.hostelBlock.findFirst({
        where: { id: blockId, companyId },
        select: { id: true },
      });
      if (!block) {
        return formatResponse(false, null, "Hostel block not found in this company", 404);
      }

      const newRoom = await prisma.hostelRoom.create({
        data: {
          blockId,
          roomNumber,
          capacity,
          type: type as any,
          floor: floor ?? null,
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:rooms:*`),
          cacheDel(`admin:rooms:*`),
        ]);
      } catch (e) {}
      return formatResponse(true, newRoom, "Room created successfully", 201);
    } catch (error: any) {
      if (error.code === "P2002") {
        return formatResponse(false, null, "Room number already exists in this block", 409);
      }
      return formatResponse(false, null, "Failed to create room", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] },
);
