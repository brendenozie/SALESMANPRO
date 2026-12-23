import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId is required", 400);
    }

    try {
      const cacheKey = buildTenantCacheKey(companyId, "room-assignments", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const [unassignedStudents, unassignedEducators, rooms] = await Promise.all([
        prisma.student.findMany({
          where: {
            companyId,
            OR: [
              { hostelMember: { is: null } },
              { hostelMember: { hostelAllocations: { none: { status: "ACTIVE" } } } },
            ],
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            admissionNumber: true,
          },
          take: 200,
        }),
        prisma.educator.findMany({
          where: {
            companyId,
            OR: [
              { hostelMember: { is: null } },
              { hostelMember: { hostelAllocations: { none: { status: "ACTIVE" } } } },
            ],
          },
          select: {
            id: true,
            loginCode: true,
            user: { select: { name: true } },
          },
          take: 200,
        }),
        prisma.hostelRoom.findMany({
          where: { block: { companyId } },
          include: {
            block: { select: { name: true } },
            allocations: {
              where: { status: "ACTIVE" },
              include: {
                hostelMember: {
                  include: {
                    student: { select: { firstName: true, lastName: true } },
                    educator: { include: { user: { select: { name: true } } } },
                  },
                },
              },
            },
          },
          take: 200,
        }),
      ]);

      const normalizedUnassigned = [
        ...unassignedStudents.map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName}`,
          idNumber: s.admissionNumber,
          type: "STUDENT",
        })),
        ...unassignedEducators.map((e) => ({
          id: e.id,
          name: e.user?.name || "Staff Member",
          idNumber: e.loginCode,
          type: "STAFF",
        })),
      ];

      const transformedRooms = rooms.map((room) => ({
        id: room.id,
        roomNumber: room.roomNumber,
        capacity: room.capacity,
        floor: room.floor,
        wing: room.block.name,
        occupancy: room.allocations.length,
        residents: room.allocations.map((alloc) => ({
          allocationId: alloc.id,
          name: alloc.hostelMember?.student
            ? `${alloc.hostelMember.student.firstName} ${alloc.hostelMember.student.lastName}`
            : alloc.hostelMember?.educator?.user?.name || `${alloc.hostelMember?.memberId}`,
          type: alloc.hostelMember?.student ? "STUDENT" : "STAFF",
          joinedAt: alloc.startDate,
        })),
      }));

      const combinedData = { unassigned: normalizedUnassigned, rooms: transformedRooms };
      try {
        await cacheSet(cacheKey, combinedData, 60);
      } catch (e) {
        console.error("Error caching room assignments data:", e);
      }

      return formatResponse(true, combinedData, "Room assignments fetched successfully", 200);
    } catch (error) {
      console.error("[ALLOCATION_DATA_GET]", error);
      return formatResponse(false, null, "Failed to fetch data", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);
