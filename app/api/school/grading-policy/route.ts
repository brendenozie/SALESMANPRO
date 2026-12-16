import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { assertSchoolRole, resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import { getEffectiveGradingPolicy } from "@/lib/school/assessmentPolicyService";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updatePolicySchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  gradingModel: z.enum(["CBC_4_LEVEL", "PERCENTAGE_LETTER", "GPA_4_SCALE", "COMPETENCY_ONLY"]),
  caWeightPercent: z.number().min(0).max(100),
  examWeightPercent: z.number().min(0).max(100),
  passMarkPercent: z.number().min(0).max(100),
  gamificationEnabled: z.boolean().optional(),
  gradeBoundaries: z.array(z.any()).optional(),
  promotionPolicy: z.any().optional(),
});

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: searchParams.get("companyId") || undefined,
    slug: searchParams.get("slug") || undefined,
  });

  const policy = await getEffectiveGradingPolicy(ctx.companyId);
  return formatResponse(true, policy, "Grading policy retrieved", 200);
});

export const PUT = withApiHandler(async (request: NextRequest) => {
  const parsed = await parseJsonBody(request, updatePolicySchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: body.companyId,
    slug: body.slug,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN"], "configure school grading policy");

  const updated = await prisma.gradingPolicy.upsert({
    where: { companyId: ctx.companyId },
    update: {
      gradingModel: body.gradingModel,
      caWeightPercent: body.caWeightPercent,
      examWeightPercent: body.examWeightPercent,
      passMarkPercent: body.passMarkPercent,
      gamificationEnabled: body.gamificationEnabled ?? true,
      ...(body.gradeBoundaries ? { gradeBoundaries: body.gradeBoundaries as any } : {}),
      ...(body.promotionPolicy ? { promotionPolicy: body.promotionPolicy as any } : {}),
    },
    create: {
      companyId: ctx.companyId,
      gradingModel: body.gradingModel,
      caWeightPercent: body.caWeightPercent,
      examWeightPercent: body.examWeightPercent,
      passMarkPercent: body.passMarkPercent,
      gamificationEnabled: body.gamificationEnabled ?? true,
      gradeBoundaries: (body.gradeBoundaries || undefined) as any,
      promotionPolicy: (body.promotionPolicy || undefined) as any,
    },
  });

  return formatResponse(true, updated, "Grading policy updated", 200);
});
