import { findForeignLink } from "@/lib/auth/tenantRecords";
import { NextResponse } from "next/server";
import { z } from "zod";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const allocatePostSchema = z.object({
  roomId: objectIdSchema,
  studentId: objectIdSchema.optional().nullable(),
  educatorId: objectIdSchema.optional().nullable(),
  endDate: z.string().optional().nullable(),
});

const allocatePatchSchema = z.object({
  allocationId: objectIdSchema,
  status: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

// 1. GET: Search for Students who are NOT yet allocated
export const GET = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) return NextResponse.json({ error: "companyId is required" }, { status: 400 });

    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || "";

    try {
      const cacheKey = buildTenantCacheKey(companyId, "allocate", { query });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}

      const students = await prisma.student.findMany({
        where: {
          companyId,
          OR: [
            { firstName: { contains: query, mode: "insensitive" } },
            { lastName: { contains: query, mode: "insensitive" } },
            { admissionNumber: { contains: query, mode: "insensitive" } },
          ],
          hostelMember: {
            hostelAllocations: {
              none: { status: "ACTIVE" },
            },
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

      try {
        if (students) {
          await cacheSet(cacheKey, students, 60);
        }
      } catch (e) {
        console.error("Error caching students data:", e);
      }

      return formatResponse(true, students, "Students fetched successfully", 200);
    } catch (error) {
      console.error("[HOSTEL_ALLOCATE_GET_ERROR]", error);
      return NextResponse.json({ error: "Search failed" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] }
);

// 2. POST: Create/Find HostelMember and Create Allocation
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json({ error: "companyId is required" }, { status: 400 });
      }

      const parsed = await parseJsonBody(req, allocatePostSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { roomId, studentId, educatorId, endDate } = parsed.data;
      const foreign = await findForeignLink(companyId, { student: studentId, educator: educatorId });
      if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

      const hasExactlyOneRecipient = Boolean(studentId) !== Boolean(educatorId);
      if (!hasExactlyOneRecipient) {
        return NextResponse.json({ error: "Exactly one of studentId or educatorId is required" }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        const room = await tx.hostelRoom.findFirst({
          where: { id: roomId, block: { companyId } },
          include: { _count: { select: { allocations: { where: { status: "ACTIVE" } } } } },
        });

        if (!room) throw new Error("ROOM_NOT_FOUND");
        if (room._count.allocations >= room.capacity) {
          throw new Error("ROOM_FULL");
        }

        const member = await tx.hostelMember.upsert({
          where: studentId ? { studentId } : { educatorId: educatorId! },
          update: { status: "ACTIVE" },
          create: {
            companyId,
            studentId: studentId || null,
            educatorId: educatorId || null,
            memberId: studentId || educatorId || `MEM-${Date.now()}`,
          },
        });

        const activeAlloc = await tx.hostelAllocation.findFirst({
          where: { hostelMemberId: member.id, status: "ACTIVE" },
        });
        if (activeAlloc) throw new Error("ALREADY_ASSIGNED");

        const allocation = await tx.hostelAllocation.create({
          data: {
            roomId,
            hostelMemberId: member.id,
            endDate: endDate ? new Date(endDate) : null,
            status: "ACTIVE",
          },
        });

        return allocation;
      });

      try {
        await cacheDel(`tenant:${companyId}:allocate:*`);
        await cacheDel(`admin:allocate:*`);
      } catch {}

      return formatResponse(true, result, "Allocation created successfully", 200);
    } catch (error: any) {
      if (error?.message === "ROOM_NOT_FOUND") {
        return formatResponse(false, null, "Room not found", 404);
      }
      if (error?.message === "ROOM_FULL") {
        return formatResponse(false, null, "Room is at maximum capacity", 400);
      }
      if (error?.message === "ALREADY_ASSIGNED") {
        return formatResponse(false, null, "Member is already assigned to a room", 409);
      }
      console.error("[HOSTEL_ALLOCATE_POST_ERROR]", error);
      return formatResponse(false, null, "Internal Server Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "companyId is required", 400);
      }

      const parsed = await parseJsonBody(req, allocatePatchSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { allocationId, status } = parsed.data;

      const updatedAllocation = await prisma.$transaction(async (tx) => {
        const existing = await tx.hostelAllocation.findFirst({
          where: { id: allocationId, hostelMember: { companyId } },
          include: { room: true },
        });

        if (!existing) {
          throw new Error("NOT_FOUND");
        }

        if (existing.status === "INACTIVE") {
          throw new Error("ALREADY_CHECKED_OUT");
        }

        return tx.hostelAllocation.update({
          where: { id: allocationId },
          data: {
            status: status || "INACTIVE",
            endDate: new Date(),
          },
        });
      });

      try {
        await cacheDel(`tenant:${companyId}:allocate:*`);
        await cacheDel(`admin:allocate:*`);
      } catch {}

      return formatResponse(true, updatedAllocation, "Resident checked out successfully", 200);
    } catch (error: any) {
      if (error?.message === "NOT_FOUND") {
        return formatResponse(false, null, "Allocation record not found", 404);
      }
      if (error?.message === "ALREADY_CHECKED_OUT") {
        return formatResponse(false, null, "Resident is already checked out", 400);
      }
      console.error("[CHECKOUT_PATCH_ERROR]", error);
      return formatResponse(false, null, "Internal Server Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
