import { CONSUMER_CONTACT, flattenConsumer } from "@/lib/properties/tenants";
import { findForeignLink } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getAllocateCandidates(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || "";

    const cacheKey = buildTenantCacheKey(companyId, "allocate", { query });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

  const consumers = await prisma.consumer.findMany({
          where: {
            companyId,
            OR: [
              { user: { is: { name: { contains: query, mode: "insensitive" } } } },
              { user: { is: { email: { contains: query, mode: "insensitive" } } } },
              { user: { is: { phone: { contains: query, mode: "insensitive" } } } },
            ],
            // A new customer has no resident record yet.
            AND: [{ OR: [{ hostelMember: { is: null } }, { hostelMember: { is: { hostelAllocations: { none: { status: "ACTIVE" } } } } }] }],
      },
      ...CONSUMER_CONTACT,
      take: 10,
    });

  const students = await prisma.student.findMany({
          where: {
            companyId,
            OR: [
              { firstName: { contains: query, mode: "insensitive" } },
              { lastName: { contains: query, mode: "insensitive" } },
              { admissionNumber: { contains: query, mode: "insensitive" } },
            ],
            hostelMember: {
              hostelAllocations: { none: { status: "ACTIVE" } },
            },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNumber: true,
        user: { select: { name: true } },
      },
      take: 10,
    });

    const candidates = [
      ...consumers.map(flattenConsumer).filter((c): c is NonNullable<typeof c> => Boolean(c)).map((c) => ({
        id: c.id,
        consumerId: c.id,
        name: c.name || "Customer",
        email: c.email,
        phone: c.phone,
        type: "CONSUMER" as const,
      })),
      ...students.map((s) => ({
        id: s.id,
        studentId: s.id,
        name: `${s.firstName} ${s.lastName}`,
        admissionNumber: s.admissionNumber,
        type: "STUDENT" as const,
      })),
    ];

    try {
      if (candidates.length > 0) {
        await cacheSet(cacheKey, candidates, 60);
      }
    } catch (e) { }

  return formatResponse(true, candidates, "Candidates fetched successfully", 200);
}

  async function createAllocation(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { roomId, consumerId, studentId, educatorId, endDate } = body;
      const foreign = await findForeignLink(companyId, { consumer: consumerId, student: studentId, educator: educatorId });
      if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

      const providedCount = [consumerId, studentId, educatorId].filter(Boolean).length;
      if (providedCount !== 1) {
        return formatResponse(
          false,
          null,
          "Exactly one recipient (consumerId, studentId, or educatorId) must be provided.",
          400
        );
      }

        if (!roomId || !isValidObjectId(roomId)) {
          return formatResponse(false, null, "Valid roomId is required", 400);
        }

        const result = await prisma.$transaction(async (tx) => {
      const room = await tx.hostelRoom.findFirst({
              where: { id: roomId, block: { companyId } },
              include: { _count: { select: { allocations: { where: { status: "ACTIVE" } } } } },
            });

            if(!room) throw new Error("Room not found for this tenant");
            if(room._count.allocations >= room.capacity) {
              throw new Error(`Room is at maximum capacity (${room.capacity} slots filled)`);
        }

      let member;
        if (consumerId) {
          member = await tx.hostelMember.upsert({
            where: { consumerId },
            update: { status: "ACTIVE" },
            create: {
              companyId,
              consumerId,
              memberId: `TENANT-${Date.now().toString().slice(-6)}`,
          },
        });
      } else if (studentId) {
        member = await tx.hostelMember.upsert({
          where: { studentId },
          update: { status: "ACTIVE" },
          create: {
            companyId,
            studentId,
            memberId: studentId || `MEM-${Date.now()}`,
        },
        });
    } else {
      member = await tx.hostelMember.upsert({
        where: { educatorId: educatorId! },
        update: { status: "ACTIVE" },
        create: {
          companyId,
          educatorId: educatorId!,
          memberId: educatorId || `STAFF-${Date.now()}`,
      },
        });
  }

  const activeAlloc = await tx.hostelAllocation.findFirst({
        where: { hostelMemberId: member.id, status: "ACTIVE" },
  });
  if (activeAlloc) {
    throw new Error("This resident already has an active room allocation.");
  }

    return tx.hostelAllocation.create({
      data: {
        roomId,
        hostelMemberId: member.id,
        endDate: endDate ? new Date(endDate) : null,
          status: "ACTIVE",
      },
      include: {
          room: { include: { block: true } },
      hostelMember: { include: { consumer: true, student: true, educator: true } },
    },
      });
});

try {
  await cacheDel(`tenant:${companyId}:allocate:*`);
  await cacheDel(`tenant:${companyId}:rooms:*`);
  await cacheDel(`admin:rooms:*`);
} catch (e) { }

return formatResponse(true, result, "Allocation created successfully", 201);
  } catch (error: any) {
  console.error("[ALLOCATE_POST_ERROR]", error);
  return formatResponse(false, null, "Failed to create allocation", 400);
}
}

  async function checkoutAllocation(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { allocationId, status } = body;

        if (!allocationId || !isValidObjectId(allocationId)) {
          return formatResponse(false, null, "Valid Allocation ID is required", 400);
        }

        const updatedAllocation = await prisma.$transaction(async (tx) => {
      const existing = await tx.hostelAllocation.findFirst({
              where: { id: allocationId, room: { block: { companyId } } },
              include: { room: { include: { block: true } } },
            });

            if(!existing) {
              throw new Error("Allocation record not found");
            }

      if(existing.status === "INACTIVE") {
              throw new Error("Resident is already checked out");
        }

          return tx.hostelAllocation.update({
            where: { id: allocationId },
            data: {
              status: status || "INACTIVE",
              endDate: new Date(),
            },
        include: { room: true, hostelMember: true },
          });
        });

        try {
          await cacheDel(`tenant:${companyId}:allocate:*`);
          await cacheDel(`tenant:${companyId}:rooms:*`);
        } catch (e) { }

        return formatResponse(true, updatedAllocation, "Resident checked out successfully", 200);
      } catch (error: any) {
        console.error("[CHECKOUT_PATCH_ERROR]", error);
        return formatResponse(false, null, "Internal Server Error", 400);
      }
    }

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
    export const GET = withApiHandler(getAllocateCandidates, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
    export const POST = withApiHandler(createAllocation, { ...handlerOptions, requiredPermissions: ["property.manage"] });
    export const PATCH = withApiHandler(checkoutAllocation, { ...handlerOptions, requiredPermissions: ["property.manage"] });
