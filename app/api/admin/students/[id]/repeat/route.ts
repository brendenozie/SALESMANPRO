import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/students/[id]/repeat/route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function repeatStudent(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const studentId = params.id;
    if (!isValidObjectId(studentId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { year, term, session, classRoomId, reason } = body;

    if (!year) {
      return formatResponse(false, null, "Year is required", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1️⃣ Get latest academic record
      const current = await tx.studentAcademicLevel.findFirst({
        where: { studentId },
        orderBy: { assignedAt: "desc" },
      });

      if (!current) {
        throw new Error("Student has no academic history");
      }

      // 2️⃣ Prevent duplicate repeat for same year
      const exists = await tx.studentAcademicLevel.findFirst({
        where: {
          studentId,
          academicLevelId: current.academicLevelId,
          year,
        },
      });

      if (exists) {
        throw new Error("Student already assigned to this level for the given year");
      }

      // 3️⃣ Create retention record
      return tx.studentAcademicLevel.create({
        data: {
          studentId,
          academicLevelId: current.academicLevelId,
          classRoomId: classRoomId ?? current.classRoomId,
          year,
          term: term ?? null,
          session: session ?? null,
          levelStatus: current.levelStatus,
          repeatReason: reason || "Retained",
        },
      });
    });

    try {
      await cacheDel(`tenant:${result.studentId}:students:*`);
      await cacheDel(`admin:students:*`);
    } catch (e) {}
    return formatResponse(true, result, "Student retained successfully", 201);
  } catch (error: any) {
    return formatResponse(false, null, "Failed to process student repeat", 500);
  }
}

export const POST = withApiHandler(repeatStudent, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "student", classRoomId: "classroom" } });
