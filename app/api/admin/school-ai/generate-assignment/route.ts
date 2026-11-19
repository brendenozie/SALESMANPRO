/**
 * POST /api/admin/school-ai/generate-assignment
 *
 * Generates a draft assignment with questions using AI.
 * OUTPUT IS DRAFT — teacher must review before publishing to students.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { schoolAIService, AssignmentGenerationInput } from "@/lib/school/schoolAIService";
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
    const subject = body.subject || body.courseName || "General Studies";
    const topic = body.topic;
    const gradeLevel = body.gradeLevel || "Grade 6";
    const questionCount = body.questionCount || (body.totalPoints ? Math.max(3, Math.min(15, Math.round(Number(body.totalPoints) / 10))) : 5);
    const questionTypes = body.questionTypes || (body.type === "Essay" ? ["essay"] : ["mcq", "short_answer"]);
    const difficulty = body.difficulty || "medium";
    const instructions = body.instructions;
    const rubric = body.rubric;
    const companyId = context.companyId || context.user?.companyId || body.companyId;

    if (!subject || !topic || !companyId) {
      return formatResponse(
        false,
        null,
        "subject (or courseName), topic, and companyId are required",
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
      assertSchoolRole(actor, ["SCHOOL_ADMIN", "TEACHER"], "generate assignments");
    } catch (err: any) {
      if (err instanceof SchoolAuthorizationError) {
        const clientErr = err.message;
    return formatResponse(false, null, clientErr, err.statusCode);
      }
      throw err;
    }

    // --- Subscription Enforcement: AI Studio requires Ghuba Starter+ ---
    const aiCheck = await enforceAiStudioAccess(companyId);
    if (!aiCheck.allowed) {
      return formatResponse(false, { upgradeRequired: aiCheck.upgradeRequired }, aiCheck.message, 403);
    }
    const input: AssignmentGenerationInput = {
      subject,
      topic,
      gradeLevel,
      questionCount: Math.min(Number(questionCount), 30),
      questionTypes,
      difficulty: (String(difficulty).toLowerCase() as any) ?? "medium",
      instructions,
      rubric: Boolean(rubric),
    };

    const draft = await schoolAIService.generateAssignment(
      input,
      companyId,
      userId,
      `assignment_gen_${uuidv4()}`
    );

    return formatResponse(
      true,
      { draft, assignment: draft, isDraft: true },
      "Assignment draft generated. Please review before publishing to students.",
      200
    );
  },
  { requireAuth: true }
);
