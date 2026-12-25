import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";


import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getEffectiveGradingPolicy } from "@/lib/school/assessmentPolicyService";
import { currentTerm, saveMark } from "@/lib/school/marks";
import { teacherReaches, teacherScope } from "@/lib/school/portalAccess";
import { verifyAuth } from "@/lib/verifyAuth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Define the type for the dynamic segment 'id' from the URL
interface Params {
  params: { id: string };
}

// Helper to transform the Prisma submission object into the desired API structure
function transformSubmissionResponse(submission: any) {
  return {
    id: submission.id,
    examId: submission.examId,
    examTitle: submission.exam?.title || 'N/A',
    examType: submission.exam?.type || 'N/A',
    examTotalPoints: submission.exam?.totalPoints || 0,
    examIsOnline: submission.exam?.isOnline || false,
    studentId: submission.studentId,
    studentName: submission.student?.user?.name || `${submission.student?.firstName || ''} ${submission.student?.lastName || ''}`.trim() || 'N/A',
    studentEmail: submission.student?.user?.email || 'N/A',
    studentAcademicLevel: submission.student?.academicLevel?.name || null,
    submittedAt: submission.submittedAt,
    score: submission.score,
    feedback: submission.feedback,
    answers: submission.answers,
    createdAt: submission.createdAt,
    updatedAt: submission.updatedAt,
  };
}

// =======================================================================
// PATCH /api/exam-submissions/[id]
// Updates an existing Exam Submission (typically for grading/feedback).
// =======================================================================
async function updateSubmission(request: Request, context: any) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { score, feedback, ...rest } = body;

  if (Object.keys(rest).length > 0) {
    console.warn("Unexpected fields in PATCH request for exam submission:", rest);
  }

  const updateData: any = {};
  const existing = await prisma.examSubmission.findFirst({
    where: { id, exam: { companyId: context.companyId } },
    select: { studentId: true, exam: { select: { id: true, courseId: true, termId: true, academicYearId: true, totalPoints: true } } },
  });
  if (!existing) return formatResponse(false, null, "Exam submission not found.", 404);
  const scope = await teacherScope(context.user, context.companyId);
  if (!(await teacherReaches(scope, { courseId: existing.exam.courseId }))) return formatResponse(false, null, "This is not one of your subjects.", 403);

  const outOf = existing.exam.totalPoints || 100;
  const mark = score === null || score === "" ? null : Number(score);
  if (score !== undefined && mark !== null && (!Number.isFinite(mark) || mark < 0 || mark > outOf)) {
    return formatResponse(false, null, `The score must be between 0 and ${outOf}.`, 400);
  }
  if (score !== undefined) Object.assign(updateData, { score: mark, reviewedAt: new Date() });
  if (feedback !== undefined) updateData.feedback = feedback;

  if (Object.keys(updateData).length === 0) {
    return formatResponse(false, null, "No fields provided for update (score or feedback required).", 400);
  }

  try {
    const updatedSubmission = await prisma.examSubmission.update({
      where: { id },
      data: updateData,
      include: {
        exam: { select: { id: true, title: true, type: true, totalPoints: true, isOnline: true, course: { select: { title: true } } } },
        student: { select: { id: true, firstName: true, lastName: true, user: { select: { name: true, email: true } }, 
        // academicLevel: { select: { id: true, name: true } } 
      } },
      },
    });

    // The mark book and the report card read from the same mark.
    if (score !== undefined && mark !== null && existing.exam.courseId) {
      const [educator, term, policy] = await Promise.all([
        prisma.educator.findFirst({ where: { userId: context.user.id, companyId: context.companyId }, select: { id: true } }),
        currentTerm(context.companyId, existing.exam.termId),
        getEffectiveGradingPolicy(context.companyId),
      ]);
      await saveMark({
        companyId: context.companyId, studentId: existing.studentId, courseId: existing.exam.courseId, examId: existing.exam.id,
        termId: term?.id, academicYearId: existing.exam.academicYearId || term?.academicYearId, score: mark, maxScore: outOf, comments: feedback,
        educatorId: educator?.id, actorUserId: context.user.id, policy,
      });
    }

    const responseData = transformSubmissionResponse(updatedSubmission);
    
    try {
      await cacheDel(`tenant:${id}:exam-submissions:*`);
      await cacheDel(`admin:exam-submissions:*`);
    } catch (e) {}
    return formatResponse(true, { data: responseData }, null, 200);
  } catch (error: any) {
    if (error.code === 'P2025') { // Record not found
      return formatResponse(false, null, "Exam submission not found.", 404);
    }
    // Let withApiHandler handle other errors (500)
    throw error;
  }
}

// =======================================================================
// DELETE /api/exam-submissions/[id]
// Deletes an Exam Submission by ID.
// =======================================================================
async function deleteSubmission(request: Request, { params }: Params) {
  
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const deletedSubmission = await prisma.examSubmission.delete({
      where: { id },
    });
    
    try {
      await cacheDel(`tenant:${id}:exam-submissions:*`);
      await cacheDel(`admin:exam-submissions:*`);
    } catch (e) {}
    return formatResponse(true, { message: "Exam submission deleted successfully", deletedId: deletedSubmission.id }, null, 200);
  } catch (error: any) {
    if (error.code === 'P2025') {
      return formatResponse(false, null, "Exam submission not found.", 404);
    }
    // Let withApiHandler handle other errors (500)
    throw error;
  }
}

// Export the handlers wrapped in the `withApiHandler` utility.
export const PATCH = withApiHandler(updateSubmission, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "examSubmission", examId: "exam", studentId: "student" } });
export const DELETE = withApiHandler(deleteSubmission, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "examSubmission", examId: "exam", studentId: "student" } });
