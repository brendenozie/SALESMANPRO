import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { announceResults } from "@/lib/school/communication";
import { getEffectiveGradingPolicy } from "@/lib/school/assessmentPolicyService";
import { currentTerm, saveMark } from "@/lib/school/marks";
import { teacherReaches, teacherScope } from "@/lib/school/portalAccess";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface Params {
  params: { id: string };
}

// =======================
// PATCH — Update submission & grade
// =======================
async function updateSubmission(request: Request, context: any) {
  const params = context.params;
  const { companyId } = context;
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const { grade, comments, reviewedById, questionGrades } = body;

  if (!id) {
    return formatResponse(false, null, "Missing submission id.", 400);
  }

  const updateData: any = {
    ...(grade !== undefined && { grade }),
    ...(comments !== undefined && { comments }),
    ...(reviewedById && { reviewedById }),
    gradedAt: new Date(),
    reviewedAt: new Date(),
  };

  const existing = await prisma.assignmentSubmission.findFirst({
    where: { id, assignment: { course: { companyId } } },
    select: { studentId: true, assignmentId: true, courseId: true, assignment: { select: { title: true, maxGrade: true, termId: true, academicYearId: true } } },
  });
  if (!existing) return formatResponse(false, null, "Submission not found.", 404);
  if (!(await teacherReaches(await teacherScope(context.user, companyId), { courseId: existing.courseId }))) {
    return formatResponse(false, null, "This is not one of your subjects.", 403);
  }
  const outOf = existing.assignment.maxGrade || 100;
  const mark = grade === null || grade === "" ? null : Number(grade);
  if (grade !== undefined && mark !== null && (!Number.isFinite(mark) || mark < 0 || mark > outOf)) {
    return formatResponse(false, null, `The grade must be between 0 and ${outOf}.`, 400);
  }
  if (grade !== undefined) updateData.grade = mark;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // 1. Bulk update question responses
      if (Array.isArray(questionGrades) && questionGrades.length) {
        await Promise.all(
          questionGrades.map((qg) =>
            tx.assignmentQuestionResponse.updateMany({
              where: { id: qg.responseId, submissionId: id },
              data: { pointsAwarded: qg.pointsAwarded },
            })
          )
        );
      }

      // 2. Update main submission
      const sub = await tx.assignmentSubmission.update({
        where: { id },
        data: updateData,
        select: {
          id: true,
          grade: true,
          comments: true,
          reviewedById: true,
          gradedAt: true,
          reviewedAt: true,
          assignmentId: true,
          studentId: true,
          courseId: true,
          companyId: true,
          assignmentQuestionResponses: {
            select: {
              id: true,
              pointsAwarded: true,
              questionId: true,
            },
          },
        },
      });

      return sub;
    });

    // The mark book and the report card read from the same mark.
    if (grade !== undefined && mark !== null) {
      const [educator, term, policy] = await Promise.all([
        prisma.educator.findFirst({ where: { userId: context.user.id, companyId }, select: { id: true } }),
        currentTerm(companyId, existing.assignment.termId),
        getEffectiveGradingPolicy(companyId),
      ]);
      await saveMark({
        companyId, studentId: existing.studentId, courseId: existing.courseId, courseAssignmentId: existing.assignmentId,
        termId: term?.id, academicYearId: existing.assignment.academicYearId || term?.academicYearId, score: mark, maxScore: outOf, comments,
        educatorId: reviewedById || educator?.id, actorUserId: context.user.id, policy,
      });
      await announceResults(companyId, {
        studentIds: [existing.studentId],
        title: `Homework marked: ${existing.assignment.title}`,
        message: `Mark: ${mark} out of ${outOf}.${comments ? ` ${comments}` : ""}`,
        key: `homework-marked:${id}:${mark}`,
      });
    }

    try {
      await cacheDel(`tenant:${id}:assignment-submissions:*`);
      await cacheDel(`admin:assignment-submissions:*`);
    } catch (e) {}

    return formatResponse(true, updated, "Grading updated successfully.", 200);
  } catch (error: any) {
    if (error.code === "P2025") {
      return formatResponse(false, null, "Submission not found.", 404);
    }

    console.error("Update submission error:", error);
    return formatResponse(false, null, "Failed to update submission.", 500);
  }
}

// =======================
// DELETE — Remove submission
// =======================
async function deleteSubmission(_request: Request, { params }: Params) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) {
    return formatResponse(false, null, "Missing submission id.", 400);
  }

  try {
    const deleted = await prisma.assignmentSubmission.deleteMany({
      where: { id },
    });

    if (!deleted.count) {
      return formatResponse(false, null, "Submission not found.", 404);
    }

    await cacheDel(`admin:assignment-submission:${id}`);
    return formatResponse(true, { deletedId: id }, "Submission deleted.", 200);
  } catch (error) {
    console.error("Delete submission error:", error);
    return formatResponse(false, null, "Failed to delete submission.", 500);
  }
}

export const PATCH = withApiHandler(updateSubmission, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "assignmentSubmission", reviewedById: "educator" } });
export const DELETE = withApiHandler(deleteSubmission, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "assignmentSubmission" } });