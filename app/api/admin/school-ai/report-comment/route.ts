/**
 * POST /api/admin/school-ai/report-comment
 *
 * Generates a draft end-of-term report card narrative comment.
 * Teacher must review and approve before saving to the grade/report record.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { schoolAIService, ReportCommentInput } from "@/lib/school/schoolAIService";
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
    const companyId = context.companyId || context.user?.companyId || body.companyId;
    const {
      studentName,
      subject,
      averageScore,
      letterGrade,
      attendancePercentage,
      participationLevel,
      extracurricularActivities,
      targetImprovementAreas,
    } = body;

    if (!studentName || !subject || averageScore === undefined || !letterGrade || !companyId) {
      return formatResponse(
        false,
        null,
        "studentName, subject, averageScore, letterGrade, and companyId are required",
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
      assertSchoolRole(actor, ["SCHOOL_ADMIN", "TEACHER"], "generate report card comments");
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

    const input: ReportCommentInput = {
      studentName,
      subject,
      averageScore: Number(averageScore),
      letterGrade,
      absences: Number(absences ?? 0),
      strengths,
      areasForImprovement,
      teacherName,
    };

    const draft = await schoolAIService.generateReportComment(
      input,
      companyId,
      userId,
      `report_comment_${uuidv4()}`
    );

    return formatResponse(
      true,
      { ...draft, isDraft: true },
      "Report comment draft generated. Please review before saving.",
      200
    );
  },
  { requireAuth: true }
);
