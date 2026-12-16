import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { assertSchoolRole, resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const competencySchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  studentId: z.string().min(1),
  termId: z.string().optional(),
  academicYearId: z.string().optional(),
  category: z.enum(["ACADEMIC", "PRACTICAL", "PERSONAL"]),
  competencyKey: z.string().min(2),
  rating: z.string().min(1),
  teacherEvidence: z.string().optional(),
});

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("studentId") || undefined;
  const termId = searchParams.get("termId") || undefined;

  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: searchParams.get("companyId") || undefined,
    slug: searchParams.get("slug") || undefined,
  });

  if (ctx.role === "PARENT") {
    if (!studentId || !ctx.linkedChildIds.includes(studentId)) {
      return formatResponse(false, null, "Access denied to student competencies", 403);
    }
  } else if (ctx.role === "STUDENT") {
    if (studentId && studentId !== ctx.studentId) {
      return formatResponse(false, null, "Access denied to another student's competencies", 403);
    }
  } else {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "view student competencies");
  }

  const targetStudentId = ctx.role === "STUDENT" ? ctx.studentId : studentId;
  const records = await prisma.studentCompetencyRecord.findMany({
    where: {
      companyId: ctx.companyId,
      ...(targetStudentId ? { studentId: targetStudentId } : {}),
      ...(termId ? { termId } : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  return formatResponse(true, records, "Competency records retrieved", 200);
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const parsed = await parseJsonBody(request, competencySchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: body.companyId,
    slug: body.slug,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "record student competencies");

  const existing = await prisma.studentCompetencyRecord.findFirst({
    where: {
      companyId: ctx.companyId,
      studentId: body.studentId,
      competencyKey: body.competencyKey,
      ...(body.termId ? { termId: body.termId } : {}),
    },
  });

  const record = existing
    ? await prisma.studentCompetencyRecord.update({
        where: { id: existing.id },
        data: {
          category: body.category,
          rating: body.rating,
          teacherEvidence: body.teacherEvidence,
          verifiedByEducatorId: ctx.educatorId || undefined,
        },
      })
    : await prisma.studentCompetencyRecord.create({
        data: {
          companyId: ctx.companyId,
          studentId: body.studentId,
          termId: body.termId || undefined,
          academicYearId: body.academicYearId || undefined,
          category: body.category,
          competencyKey: body.competencyKey,
          rating: body.rating,
          teacherEvidence: body.teacherEvidence,
          verifiedByEducatorId: ctx.educatorId || undefined,
        },
      });

  return formatResponse(true, record, "Competency assessment saved", 200);
});
