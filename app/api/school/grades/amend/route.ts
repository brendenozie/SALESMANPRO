import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertSchoolRole, resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import { amendGradeWithAudit } from "@/lib/school/assessmentPolicyService";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const amendSchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  gradeId: z.string().min(1),
  newScore: z.number().min(0),
  newStatus: z.enum(["ASSESSED", "ABSENT", "EXEMPTED", "INCOMPLETE", "NOT_ASSESSED"]).optional(),
  reason: z.string().min(3, "Amendment reason is required for audit trail"),
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const parsed = await parseJsonBody(request, amendSchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: body.companyId,
    slug: body.slug,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "amend student grades");

  const result = await amendGradeWithAudit({
    companyId: ctx.companyId,
    gradeId: body.gradeId,
    newScore: body.newScore,
    newStatus: body.newStatus,
    reason: body.reason,
    amendedById: ctx.userId || ctx.actorId,
  });

  return formatResponse(true, result, "Grade amended with audit record", 200);
});
