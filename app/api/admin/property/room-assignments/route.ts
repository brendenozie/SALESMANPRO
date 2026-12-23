import { CONSUMER_CONTACT, flattenConsumer } from "@/lib/properties/tenants";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

  async function getRoomAssignments(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant context is required", 403);
    }

    try {
      const cacheKey = buildTenantCacheKey(companyId, "room-assignments", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const [unassignedConsumers, unassignedStudents, unassignedEducators, rooms] = await Promise.all([
        prisma.consumer.findMany({
          where: {
            companyId,
            OR: [
              { hostelMember: { is: null } },
              { hostelMember: { hostelAllocations: { none: { status: "ACTIVE" } } } },
            ],
          },
          ...CONSUMER_CONTACT,
          take: 100,
        }),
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
                    consumer: CONSUMER_CONTACT,
                    student: { select: { firstName: true, lastName: true } },
                    educator: { include: { user: { select: { name: true } } } },
                  },
                },
              },
            },
          },
        }),
      ]);

      const normalizedUnassigned = [
          ...unassignedConsumers.map(flattenConsumer).filter((c): c is NonNullable<typeof c> => Boolean(c)).map((c) => ({
            id: c.id,
            consumerId: c.id,
            name: c.name || c.email || "Tenant",
            idNumber: c.phone || c.email || "TENANT",
            type: "CONSUMER",
          })),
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
          : alloc.hostelMember?.educator?.user?.name ||
        alloc.hostelMember?.consumer?.user?.name ||
        "Tenant",
      })),
  }));

  const payload = {
    unassigned: normalizedUnassigned,
    rooms: transformedRooms,
  };

  try {
  await cacheSet(cacheKey, payload, 60);
} catch (e) { }

return formatResponse(true, payload, "Room assignments fetched successfully", 200);
  } catch (error) {
  console.error("[ROOM_ASSIGNMENTS_GET_ERROR]", error);
  return formatResponse(false, null, "Failed to fetch room assignments", 500);
}
}

export const GET = withApiHandler(getRoomAssignments, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"],
});
