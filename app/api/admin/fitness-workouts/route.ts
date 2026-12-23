import { findForeignLink } from "@/lib/auth/tenantRecords";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { TrainingPlanStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_req, { companyId }) => {
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }

    const [exercises, plans] = await Promise.all([
      prisma.fitnessExercise.findMany({
        take: 200,
        where: { companyId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.fitnessTrainingPlan.findMany({
        take: 200,
        where: { companyId },
        include: {
          consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
          trainer: { select: { id: true, user: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return formatResponse(true, { exercises, plans }, "Workouts and exercises fetched", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }

    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const foreign = await findForeignLink(companyId, { consumer: body.consumerId, educator: body.trainerId });
    if (foreign) return formatResponse(false, null, "Member or trainer not found for this company", 404);

    if (body.kind === "exercise") {
      if (!body.name || !body.category || !body.muscleGroup) {
        return formatResponse(false, null, "name, category, and muscleGroup are required", 400);
      }

      const exercise = await prisma.fitnessExercise.create({
        data: {
          companyId,
          name: body.name,
          category: body.category,
          muscleGroup: body.muscleGroup,
          equipmentNeeded: body.equipmentNeeded || null,
          difficulty: body.difficulty || "INTERMEDIATE",
          instructions: body.instructions || null,
          defaultSets: body.defaultSets ? parseInt(body.defaultSets, 10) : 3,
          defaultReps: body.defaultReps ? parseInt(body.defaultReps, 10) : 10,
          restDurationSec: body.restDurationSec ? parseInt(body.restDurationSec, 10) : 60,
        },
      });
      return formatResponse(true, exercise, "Exercise created", 201);
    }

    if (!body.title) {
      return formatResponse(false, null, "Plan title is required", 400);
    }

    const plan = await prisma.fitnessTrainingPlan.create({
      data: {
        companyId,
        title: body.title,
        description: body.description || null,
        consumerId: body.consumerId || null,
        trainerId: body.trainerId || null,
        status: (body.status as TrainingPlanStatus) || TrainingPlanStatus.ACTIVE,
        weeksCount: body.weeksCount ? parseInt(body.weeksCount, 10) : 4,
        difficulty: body.difficulty || "INTERMEDIATE",
        scheduleJson: body.scheduleJson || null,
      },
      include: {
        consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
        trainer: { select: { id: true, user: { select: { name: true } } } },
      },
    });

    return formatResponse(true, plan, "Training plan created", 201);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
