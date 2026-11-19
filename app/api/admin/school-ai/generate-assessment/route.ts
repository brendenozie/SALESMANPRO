/**
 * POST /api/admin/school-ai/generate-assessment
 *
 * Generates a structured examination paper and confidential marking scheme in Draft mode.
 * Validates that question marks sum to totalMarks and holds the exam in Pending Approval
 * (isPublished: false) until approved by an authorized Teacher or School Administrator.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";
import { resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import { SchoolOperationsService } from "@/lib/school/schoolOperationsService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (request: NextRequest, context) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId || context.user?.companyId || body.companyId;
    const subject = body.subject || body.courseName || "Mathematics";
    const topic = body.topic || "Term Topics";
    const gradeLevel = body.gradeLevel || "Grade 6";
    const questionCount = Number(body.questionCount || 5);
    const totalMarks = Number(body.totalMarks || questionCount * 6 || 30);
    const durationMinutes = Number(body.durationMinutes || 60);

    if (!companyId || !topic) {
      return formatResponse(
        false,
        null,
        "companyId and topic are required to generate an examination.",
        400,
      );
    }

    const aiCheck = await enforceAiStudioAccess(companyId);
    if (!aiCheck.allowed) {
      return formatResponse(
        false,
        { upgradeRequired: aiCheck.upgradeRequired },
        aiCheck.message,
        403,
      );
    }

    const actorCtx = await resolveSchoolActorContext({
      req: request,
      companyId,
      userId: context.user?.id,
    });

    const examResult = await SchoolOperationsService.createDraftExamWithQuestions(actorCtx, {
      courseId: body.courseId,
      academicLevelId: body.academicLevelId,
      termId: body.termId,
      categoryId: body.categoryId,
      subject,
      gradeLevel,
      topic,
      durationMinutes,
      totalMarks,
      SaveToDatabase: body.saveToDatabase !== false,
    });

    return formatResponse(
      true,
      {
        assessment: examResult.assessment,
        draft: examResult.assessment,
        examId: examResult.examId,
        taskId: examResult.taskId,
        approvalId: examResult.approvalId,
        requiresApproval: true,
        isPublished: false,
      },
      "Examination paper and confidential marking scheme generated in Draft mode. Review and approve before publishing.",
      200,
    );
  },
  { requireAuth: true },
);

