/**
 * GET /api/admin/report-card/[studentId]?termId=xxx&companyId=xxx&curriculum=CBC
 *
 * Generate official report card for student specified in route parameter.
 * Supports both Kenyan CBC (Competency-Based Curriculum) and Traditional Grading systems.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { generateReportCard } from "@/lib/school/schoolService";
import { generateCbcReportCard } from "@/lib/school/cbcEngine";

export const GET = withApiHandler(
  async (request: NextRequest, context) => {
    const { studentId } = await context.params;
    const { searchParams } = new URL(request.url);
    const termId = searchParams.get("termId");
    const companyId = context.companyId;
    const curriculum = searchParams.get("curriculum") || "CBC";
    const academicYear = searchParams.get("academicYear") || undefined;
    const termName = searchParams.get("term") || searchParams.get("termName") || undefined;

    if (!studentId || !companyId) {
      return formatResponse(
        false,
        null,
        "studentId and companyId (or slug) are required",
        400,
      );
    }

    try {
      if (curriculum.toUpperCase() === "CBC" || !termId) {
        // Generate Kenyan CBC Competency Report Card
        const cbcReport = await generateCbcReportCard(studentId, {
          companyId,
          termId: termId || undefined,
          academicYear,
          termName,
        });

        return formatResponse(
          true,
          cbcReport,
          "Kenyan CBC Performance Report Card generated successfully",
          200,
        );
      } else {
        // Generate standard report card
        const standardReport = await generateReportCard(studentId, termId, companyId);
        return formatResponse(
          true,
          standardReport,
          "Standard Report card generated successfully",
          200,
        );
      }
    } catch (error: any) {
      console.error("[REPORT_CARD_GENERATION_ERROR]", error);
      return formatResponse(
        false,
        null,
        "Failed to generate report card",
        500,
      );
    }
  },
  { requireAuth: true, requireTenant: true, companyFromSlug: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { studentId: "student", termId: "term" } },
);
