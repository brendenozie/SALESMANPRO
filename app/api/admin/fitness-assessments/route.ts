import { ownsRecords } from "@/lib/auth/tenantRecords";
import { FITNESS_COACH, memberScope, planScope, seesOwnOnly } from "@/lib/fitness/access";
import { memberWhere } from "@/lib/fitness/members";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (request, { companyId, authContext }) => {
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }

    const { searchParams } = new URL(request.url);
    const consumerId = searchParams.get("consumerId") || undefined;

    const assessments = await prisma.fitnessAssessment.findMany({
      where: {
        companyId,
        ...planScope(authContext),
        ...(consumerId ? { consumerId } : {}),
      },
      include: {
        consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
        trainer: { select: { id: true, user: { select: { name: true } } } },
      },
      orderBy: { assessedAt: "desc" },
      take: 50,
    });

    return formatResponse(true, assessments, "Assessments fetched", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", ...FITNESS_COACH] }
);

export const POST = withApiHandler(
  async (request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    if (!body.consumerId) {
      return formatResponse(false, null, "consumerId is required", 400);
    }

    const member = await prisma.consumer.findFirst({
      where: { AND: [{ id: body.consumerId }, memberWhere(companyId), memberScope(context.authContext, companyId)] },
      select: { id: true },
    });
    if (!member) {
      return formatResponse(false, null, "Member not found for this company", 404);
    }

    let trainerId = seesOwnOnly(context.authContext) ? null : body.trainerId || null;
    if (!(await ownsRecords(companyId, "educator", trainerId))) {
      return formatResponse(false, null, "Trainer not found for this company", 404);
    }
    if (!trainerId && user?.id) {
      const ed = await prisma.educator.findFirst({
        where: { companyId, userId: user.id },
        select: { id: true },
      });
      if (ed) trainerId = ed.id;
    }

    const assessment = await prisma.fitnessAssessment.create({
      data: {
        companyId,
        consumerId: body.consumerId,
        trainerId,
        weightKg: body.weightKg ? parseFloat(body.weightKg) : null,
        bodyFatPct: body.bodyFatPct ? parseFloat(body.bodyFatPct) : null,
        restingHr: body.restingHr ? parseInt(body.restingHr, 10) : null,
        strengthNotes: body.strengthNotes || null,
        cardioNotes: body.cardioNotes || null,
        mobilityNotes: body.mobilityNotes || null,
        goals: body.goals || null,
      },
      include: {
        consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
        trainer: { select: { id: true, user: { select: { name: true } } } },
      },
    });

    return formatResponse(true, assessment, "Fitness assessment recorded", 201);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_COACH }
);
