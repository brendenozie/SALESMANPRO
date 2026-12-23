import { NextResponse } from "next/server";
import { z } from "zod";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateRoomSchema = z.object({
  roomNumber: z.string().trim().optional(),
  capacity: z.union([z.number(), z.string()]).optional(),
  type: z.string().trim().optional(),
  floor: z.union([z.number(), z.string()]).optional().nullable(),
  rentPerMonth: z.union([z.number(), z.string()]).optional(),
  isAvailable: z.boolean().optional(),
});

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json({ error: "Missing companyId" }, { status: 400 });
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid Room ID is required" }, { status: 400 });
      }

      const cacheKey = buildTenantCacheKey(companyId, `room:${id}`, {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

      const room = await prisma.hostelRoom.findFirst({
        where: { id, block: { companyId } },
        include: {
          block: {
            select: { name: true, type: true },
          },
          allocations: {
            where: { status: "ACTIVE" },
            include: {
              hostelMember: {
                include: {
                  student: true,
                  educator: { include: { user: { select: { name: true } } } },
                },
              },
            },
          },
          maintenanceRequests: {
            where: { status: "PENDING" },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!room) {
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }

      const transformedRoom = {
        id: room.id,
        roomNumber: room.roomNumber,
        type: room.type,
        floor: room.floor,
        capacity: room.capacity,
        occupancy: room.allocations.length,
        availableSlots: Math.max(0, room.capacity - room.allocations.length),
        wing: room.block.name,
        blockType: room.block.type,
        status: room.allocations.length >= room.capacity ? "FULL" : "AVAILABLE",
        residents: room.allocations.map((alloc) => ({
          allocationId: alloc.id,
          memberId: alloc.hostelMember?.id,
          name: alloc.hostelMember?.student
            ? `${alloc.hostelMember.student.firstName} ${alloc.hostelMember.student.lastName}`
            : alloc.hostelMember?.educator?.user?.name || "Unknown",
          type: alloc.hostelMember?.student ? "STUDENT" : "STAFF",
          joinedAt: alloc.startDate,
        })),
        maintenance: {
          hasActiveIssues: room.maintenanceRequests.length > 0,
          count: room.maintenanceRequests.length,
          latest: room.maintenanceRequests[0] || null,
        },
        amenities: ["High-speed Wi-Fi", "Daily Cleaning", "Climate Control"],
      };

      try {
        await cacheSet(cacheKey, transformedRoom, 60);
      } catch (e) {
        console.error("Error caching room data:", e);
      }

      return formatResponse(true, transformedRoom, "Room details fetched successfully", 200);
    } catch (error) {
      console.error("[ROOM_GET_BY_ID]", error);
      return formatResponse(false, null, "Failed to fetch room details", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] }
);

export const PUT = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Missing companyId", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid Room ID is required", 400);
      }

      const parsed = await parseJsonBody(req, updateRoomSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { roomNumber, capacity, type, floor, rentPerMonth, isAvailable } = parsed.data;

      const existing = await prisma.hostelRoom.findFirst({
        where: { id, block: { companyId } },
      });

      if (!existing) {
        return formatResponse(false, null, "Room not found", 404);
      }

      const updated = await prisma.hostelRoom.update({
        where: { id },
        data: {
          roomNumber: roomNumber || existing.roomNumber,
          capacity: capacity !== undefined ? parseInt(String(capacity), 10) : existing.capacity,
          type: (type as any) || existing.type,
          floor: floor !== undefined ? (floor ? parseInt(String(floor), 10) : null) : existing.floor,
          rentPerMonth:
            rentPerMonth !== undefined ? parseFloat(String(rentPerMonth)) : existing.rentPerMonth,
          isAvailable: isAvailable !== undefined ? isAvailable : existing.isAvailable,
        },
      });

      try {
        await cacheDel(`tenant:*:rooms:*`);
        await cacheDel(`admin:rooms:*`);
      } catch { }

      return formatResponse(true, updated, "Room updated successfully", 200);
    } catch (error) {
      console.error("[ROOM_UPDATE_ERROR]", error);
      return formatResponse(false, null, "Failed to update room", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);

export const DELETE = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Missing companyId", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid Room ID is required", 400);
      }

      const existing = await prisma.hostelRoom.findFirst({
        where: { id, block: { companyId } },
        include: {
          allocations: { where: { status: "ACTIVE" } },
        },
      });

      if (!existing) {
        return formatResponse(false, null, "Room not found", 404);
      }

      if (existing.allocations.length > 0) {
        return formatResponse(false, null, "Cannot delete room with active residents", 400);
      }

      await prisma.hostelMaintenanceRequest.deleteMany({ where: { roomId: id } });
      await prisma.hostelAllocation.deleteMany({ where: { roomId: id } });

      await prisma.hostelRoom.delete({
        where: { id },
      });

      try {
        await cacheDel(`tenant:*:rooms:*`);
        await cacheDel(`admin:rooms:*`);
      } catch { }

      return formatResponse(true, null, "Room deleted successfully", 200);
    } catch (error) {
      console.error("[ROOM_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete room", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
