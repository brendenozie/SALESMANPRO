import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/students/[id]/promote/route.ts
import prisma from "@/server/db/prismadb";
import { StudentLevelStatus } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function promoteStudent(req: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  try {
    const studentId = params.id;
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const {
      fromAcademicLevelId,
      year,
    } = body;

    if (!nextAcademicLevelId || !year) {
      return formatResponse(false, null, "Next academic level and year are required", 400);
    }

    const students = await prisma.studentAcademicLevel.findMany({
      take: 1000,
      where: {
        academicLevelId: fromAcademicLevelId,
        year: year,
      },
      select: { studentId: true },
    });

  const result = await prisma.$transaction(
      students.map(s =>
        prisma.studentAcademicLevel.create({
          data: {
            studentId: s.studentId,
            academicLevelId: toAcademicLevelId,
            year,
            term,
            session,
          },
        })
      )
    );

    try {
      await cacheDel(`tenant:${companyId}:promote-bulk:*`);
      await cacheDel(`admin:promote-bulk:*`);
    } catch (e) {}
    return formatResponse(true, result, "Student promoted successfully", 201);
  } catch (error: any) {
    return formatResponse(false, null, "Failed to bulk promote students", 500);
  }
}

export const POST = withApiHandler(promoteStudent);
