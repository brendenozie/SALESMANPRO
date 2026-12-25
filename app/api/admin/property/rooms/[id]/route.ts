import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { LIVE_LEASE, syncUnit } from "@/lib/properties/units";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getRoomById(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid Room ID", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "rooms", { id });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

  const room = await prisma.hostelRoom.findFirst({
            where: { id, block: { companyId } },
            include: {
              block: { select: { name: true, type: true, companyId: true } },
              allocations: {
                where: { status: "ACTIVE" },
                include: {
                  hostelMember: {
                    include: {
                      student: true,
                      educator: { include: { user: { select: { name: true } } } },
                      consumer: { include: { user: { select: { name: true } } } },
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
      return formatResponse(false, null, "Room not found", 404);
    }

    const transformedRoom = {
      id: room.id,
      roomNumber: room.roomNumber,
      type: room.type,
      floor: room.floor,
      capacity: room.capacity,
      rentPerMonth: room.rentPerMonth,
      isAvailable: room.isAvailable,
      listingId: room.listingId,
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
          : alloc.hostelMember?.educator?.user?.name ||
          alloc.hostelMember?.consumer?.user?.name ||
          "N/A",
        type: alloc.hostelMember?.student
          ? "STUDENT"
          : alloc.hostelMember?.educator
            ? "STAFF"
            : "CONSUMER",
        joinedAt: alloc.startDate,
      })),
      maintenance: {
        hasActiveIssues: room.maintenanceRequests.length > 0,
        count: room.maintenanceRequests.length,
        latest: room.maintenanceRequests[0] || null,
      },
    };

    try {
      await cacheSet(cacheKey, transformedRoom, 60);
    } catch (e) { }

  return formatResponse(true, transformedRoom, "Room details fetched successfully", 200);
}

    async function updateRoom(req: Request, context: HandlerContext) {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

      const id = context.params?.id;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid Room ID", 400);
      }

      const existing = await prisma.hostelRoom.findFirst({
        where: { id, block: { companyId } },
        include: { block: true, allocations: { where: { status: "ACTIVE" } } },
      });

      if (!existing) {
        return formatResponse(false, null, "Room not found", 404);
      }

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { roomNumber, type, floor, capacity, rentPerMonth } = body;
      if (rentPerMonth !== undefined && !(Number(rentPerMonth) >= 0)) return formatResponse(false, null, "Enter a valid monthly rent", 400);

      if (capacity !== undefined && capacity < existing.allocations.length) {
        return formatResponse(
          false,
          null,
          `Cannot reduce capacity to ${capacity} because room currently has ${existing.allocations.length} active occupants.`,
          400
        );
      }

      const updateData: any = {};
      if (roomNumber !== undefined) updateData.roomNumber = roomNumber;
      if (type !== undefined) updateData.type = type;
      if (floor !== undefined) updateData.floor = Number(floor);
      if (capacity !== undefined) updateData.capacity = Number(capacity);
      if (rentPerMonth !== undefined) updateData.rentPerMonth = Number(rentPerMonth);

      const updated = await prisma.hostelRoom.update({
        where: { id },
        data: updateData,
        include: { block: true },
      });
      // The website shows the rent of a unit it advertises.
      if (rentPerMonth !== undefined && updated.listingId) {
        await prisma.marketplaceListings.update({ where: { id: updated.listingId, companyId }, data: { sellingPrice: updated.rentPerMonth, finalPrice: updated.rentPerMonth } });
      }
      await syncUnit(companyId, updated.id);

      try {
        await cacheDel(`tenant:${companyId}:rooms:*`);
        await cacheDel(`admin:rooms:*`);
      } catch (e) { }

    return formatResponse(true, updated, "Room updated successfully", 200);
  }

  async function deleteRoom(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

        const id = context.params?.id;
        if (!isValidObjectId(id)) {
          return formatResponse(false, null, "Invalid Room ID", 400);
        }

        const existing = await prisma.hostelRoom.findFirst({
          where: { id, block: { companyId } },
          include: {
            block: true,
            allocations: { where: { status: "ACTIVE" } },
          },
        });

        if (!existing) {
          return formatResponse(false, null, "Room not found", 404);
        }

        if (existing.allocations.length > 0) {
          return formatResponse(
            false,
            null,
            `Cannot delete room with ${existing.allocations.length} active occupants. Reassign occupants first.`,
            400
          );
        }

        const [leases, invoices] = await Promise.all([
          prisma.propertyLease.count({ where: { companyId, roomId: id, status: { in: [...LIVE_LEASE] } } }),
          prisma.hostelFee.count({ where: { companyId, roomId: id } }),
        ]);
        if (leases || invoices) return formatResponse(false, null, leases ? "This unit has a lease. End it first" : "This unit has invoices, which are part of your records", 409);

        await prisma.hostelRoom.delete({ where: { id } });

        try {
          await cacheDel(`tenant:${companyId}:rooms:*`);
          await cacheDel(`admin:rooms:*`);
        } catch (e) { }

        return formatResponse(true, null, "Room deleted successfully", 200);
      }

  const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
  export const GET = withApiHandler(getRoomById, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
  export const PATCH = withApiHandler(updateRoom, { ...handlerOptions, requiredPermissions: ["property.manage"] });
  export const PUT = withApiHandler(updateRoom, { ...handlerOptions, requiredPermissions: ["property.manage"] });
  export const DELETE = withApiHandler(deleteRoom, { ...handlerOptions, requiredPermissions: ["property.manage"] });
