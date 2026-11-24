import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["TRAINING_INSTITUTE", "HYBRID"],
      "Training cohorts & practical evaluations"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, "Training cohort operation failed", err.statusCode || 500);
    }
    throw err;
  }

  const [cohorts, practicals] = await Promise.all([
    prisma.aIAgentTask.findMany({
      where: { companyId, taskType: "TRAINING_COHORT" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.aIAgentTask.findMany({
      where: { companyId, taskType: "TRAINING_PRACTICAL_EVAL" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return formatResponse(true, { cohorts, practicals }, "Training data retrieved", 200);
});

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  if (!auth.success || !auth.user?.id) return formatResponse(false, null, "Authentication required", 401);
  const parsed_body = await parseJsonBody(request, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { action } = body;

  if (!companyId || !action) {
    return formatResponse(false, null, "companyId and action are required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["TRAINING_INSTITUTE", "HYBRID"],
      "Training cohorts & practical evaluations"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, "Training cohort operation failed", err.statusCode || 500);
    }
    throw err;
  }

  if (action === "CREATE_COHORT") {
    const { cohortName, programmeId, startDate, endDate, capacity, employerSponsor } = body;
    if (!cohortName) {
      return formatResponse(false, null, "cohortName is required", 400);
    }
    const created = await prisma.aIAgentTask.create({
      data: {
        companyId,
        userId: auth.user.id,
        taskType: "TRAINING_COHORT",
        prompt: cohortName,
        status: "COMPLETED",
        result: {
          cohortName,
          programmeId: programmeId || null,
          startDate: startDate || null,
          endDate: endDate || null,
          capacity: Number(capacity || 30),
          employerSponsor: employerSponsor || null,
        },
      },
    });
    return formatResponse(true, created, "Training cohort created", 201);
  }

  if (action === "RECORD_PRACTICAL") {
    const { cohortId, traineeName, traineeUserId, competencyOutcome, notes } = body;
    if (!traineeName || !competencyOutcome) {
      return formatResponse(false, null, "traineeName and competencyOutcome are required", 400);
    }
    const outcome = competencyOutcome === "COMPETENT" ? "COMPETENT" : "NOT_YET_COMPETENT";
    const created = await prisma.aIAgentTask.create({
      data: {
        companyId,
        userId: auth.user.id,
        taskType: "TRAINING_PRACTICAL_EVAL",
        prompt: `${traineeName} — ${outcome}`,
        status: "COMPLETED",
        result: {
          cohortId: cohortId || null,
          traineeName,
          traineeUserId: traineeUserId || null,
          competencyOutcome: outcome,
          notes: notes || "",
          assessorName: auth.user.name || "Trainer",
          evaluatedAt: new Date().toISOString(),
        },
      },
    });
    return formatResponse(true, created, "Practical evaluation recorded", 201);
  }

  return formatResponse(false, null, "Unsupported training action", 400);
});
