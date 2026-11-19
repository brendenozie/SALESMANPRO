/**
 * POST /api/admin/school-ai/grade-assist
 *
 * AI grading assistance — suggests a grade and feedback for a student submission.
 *
 * CRITICAL INVARIANT:
 * This endpoint NEVER writes a grade to the database.
 * It returns suggestedScore and feedback as a DRAFT.
 * The teacher must:
 *   1. Review the suggestion
 *   2. Edit if needed
 *   3. Explicitly save via POST /api/admin/grades
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { schoolAIService, GradingFeedbackInput } from "@/lib/school/schoolAIService";
import { v4 as uuidv4 } from "uuid";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";
import {
  resolveSchoolActorContext,
  assertSchoolRole,
  SchoolAuthorizationError,
} from "@/lib/school/schoolAuthContext";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (request: NextRequest, context) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const submissionText = body.submissionText || body.submissionContent;
    const questionText = body.questionText || body.assignmentTitle || "Assignment Evaluation";
    const maxPoints = body.maxPoints || body.maxScore || 100;
    const rubric = body.rubric;
    const subject = body.subject || body.assignmentTitle || "General Studies";
    const gradeLevel = body.gradeLevel || "General";
    const companyId = context.companyId || context.user?.companyId || body.companyId;

    if (!submissionText || !companyId) {
      return formatResponse(
        false,
        null,
        "submissionText (or submissionContent) and companyId are required",
        400
      );
    }

    const userId = context.user?.id;
    if (!userId) return formatResponse(false, null, "Authentication required", 401);

    try {
      const actor = await resolveSchoolActorContext({
        companyId,
        userId,
        userEmail: context.user?.email,
      });
      assertSchoolRole(actor, ["SCHOOL_ADMIN", "TEACHER"], "use grading assistant");
    } catch (err: any) {
      if (err instanceof SchoolAuthorizationError) {
        const clientErr = err.message;
    return formatResponse(false, null, clientErr, err.statusCode);
      }
      throw err;
    }

    const aiCheck = await enforceAiStudioAccess(companyId);
    if (!aiCheck.allowed) {
      return formatResponse(false, { upgradeRequired: aiCheck.upgradeRequired }, aiCheck.message, 403);
    }

    const input: GradingFeedbackInput = {
      submissionText,
      questionText,
      maxPoints: Number(maxPoints),
      rubric,
      subject,
      gradeLevel: gradeLevel ?? "General",
    };

    const draft = await schoolAIService.generateGradingFeedback(
      input,
      companyId,
      userId,
      `grade_assist_${uuidv4()}`
    );

    return formatResponse(
      true,
      {
        ...draft,
        feedback: draft,
        isDraft: true,
        warning: "This is an AI suggestion only. Teacher must review and approve before saving the grade.",
      },
      "Grading suggestion generated",
      200
    );
  },
  { requireAuth: true }
);
