import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/students/[id]/promote/route.ts
import prisma from "@/server/db/prismadb";
import { StudentLevelStatus } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function promoteStudent(req: Request, context: any) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId;
  try {
    const studentId = params.id;
    if (!isValidObjectId(studentId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const {
      academicLevelId,
      classRoomId,
      year,
      term,
      session,
      levelStatus,
    } = body;

    if (!academicLevelId || !year) {
      return formatResponse(false, null, "Next academic level and year are required", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1️⃣ Validate student
      const student = await tx.student.findUnique({ where: { id: studentId } });
      if (!student) throw new Error("Student not found");

      // 2️⃣ Validate academic level
      const academicLevel = await tx.academicLevel.findUnique({
        where: { id: academicLevelId },
      });
      if (!academicLevel) throw new Error("Invalid academic level");

      // 3️⃣ Validate classroom (optional)
      let classroom = null;
      if (classRoomId) {
        classroom = await tx.classroom.findUnique({
          where: { id: classRoomId },
        });
        if (!classroom) throw new Error("Invalid classroom");
      }

      // 4️⃣ Prevent duplicate promotion for same year + level
      const exists = await tx.studentAcademicLevel.findFirst({
        where: {
          studentId,
          academicLevelId,
          year,
        },
      });

      // if (exists) {
      //   throw new Error("Student already promoted to this level for the given year");
      // }

      // 5️⃣ Create promotion record
      const promotion = await tx.studentAcademicLevel.create({
        data: {
          studentId,
          academicLevelId,
          classRoomId: classRoomId || null,
          year,
          term: term || null,
          session: session || null,
          levelStatus: levelStatus || StudentLevelStatus.JUNIOR,
        },
      });

      // 6️⃣ Update quick-access student status (optional but useful)
      await tx.student.update({
        where: { id: studentId },
        data: {
          academicLevel: levelStatus || student.academicLevel,
          currentClass: `${academicLevel.name} - ${classroom ? classroom.name : "N/A"}` || student.currentClass, // optional: deprecate this field
        },
      });

      return promotion;
    });

    try {
      await cacheDel(`tenant:${student.companyId}:students:*`);
      await cacheDel(`admin:students:*`);
    } catch (e) {}
    
    return formatResponse(true, result, "Student promoted successfully", 201);
  } catch (error: any) {
    return formatResponse(false, null, "Failed to promote student", 500);
  }
}

export const POST = withApiHandler(promoteStudent, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "student", studentId: "student", academicLevelId: "academicLevel", classRoomId: "classroom" } });
