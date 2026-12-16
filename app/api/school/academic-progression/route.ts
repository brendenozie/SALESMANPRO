import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertSchoolRole, resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import {
  executeBulkPromotion,
  previewYearProgression,
} from "@/lib/school/academicProgressionService";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const bulkPromotionSchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  fromAcademicYearId: z.string().optional(),
  toAcademicYearId: z.string().optional(),
  decisions: z.array(
    z.object({
      studentId: z.string().min(1),
      fromAcademicLevelId: z.string().nullable().optional(),
      toAcademicLevelId: z.string().nullable().optional(),
      toClassroomId: z.string().nullable().optional(),
      decision: z.enum(["PROMOTED", "CONDITIONAL", "REPEATED", "GRADUATED", "TRANSFERRED"]),
      finalAverage: z.number().nullable().optional(),
      notes: z.string().optional(),
    })
  ),
});

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: searchParams.get("companyId") || undefined,
    slug: searchParams.get("slug") || undefined,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "preview academic year progression");
  const preview = await previewYearProgression({
    companyId: ctx.companyId,
    fromAcademicYearId: searchParams.get("fromAcademicYearId") || undefined,
  });
  return formatResponse(true, preview, "Academic progression preview generated", 200);
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const parsed = await parseJsonBody(request, bulkPromotionSchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: body.companyId,
    slug: body.slug,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN"], "execute bulk student promotion");

  const result = await executeBulkPromotion({
    companyId: ctx.companyId,
    approvedById: ctx.userId || ctx.actorId,
    fromAcademicYearId: body.fromAcademicYearId,
    toAcademicYearId: body.toAcademicYearId,
    decisions: body.decisions,
  });

  return formatResponse(
    true,
    result,
    `Processed ${result.processed} student progression decision(s) while preserving historical records.`,
    200
  );
});
