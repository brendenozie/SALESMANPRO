import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import {
  getAdaptiveRecommendations,
  LearningContextType,
  recordActivityOutcome,
  updateLearnerWeeklyGoal,
} from "@/lib/learning-engine/engagementAndMasteryService";
import {
  adaptLegacyActivityToUniversal,
  LearningActivityDefinition,
} from "@/lib/learning-engine/activityEngine";
import { getLessonAuthoredActivities } from "@/lib/learning-engine/lessonActivitiesStore";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();

function isValidObjectId(id?: string | null): boolean {
  return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
}

export const GET = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");
  const contextType = (searchParams.get("contextType") || "ONLINE_COURSE") as LearningContextType;

  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const recommendations = await getAdaptiveRecommendations(companyId, auth.user.id, contextType);
  return formatResponse(true, recommendations, "Adaptive learning profile loaded", 200);
});

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const parsed_body = await parseJsonBody(request, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const {
    contextType = "ONLINE_COURSE",
    action,
    weeklyGoalLessons,
    activity,
    activityId,
    lessonId,
    response,
    timeSpentSeconds,
    attemptsCount,
  }: {
    companyId?: string;
    contextType?: LearningContextType;
    action?: string;
    weeklyGoalLessons?: number;
    activity?: LearningActivityDefinition;
    activityId?: string;
    lessonId?: string;
    response?: any;
    timeSpentSeconds?: number;
    attemptsCount?: number;
  } = body;

  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  if (action === "SET_WEEKLY_GOAL") {
    const state = await updateLearnerWeeklyGoal(
      companyId,
      auth.user.id,
      contextType,
      Number(weeklyGoalLessons) || 5
    );
    return formatResponse(true, state, "Weekly learning goal saved", 200);
  }

  // Pause / Resume draft progress persistence
  if (action === "SAVE_PROGRESS") {
    const targetId = activityId || activity?.id;
    if (!targetId) {
      return formatResponse(false, null, "activityId is required to save progress", 400);
    }
    const draftKey = `learning_draft:${auth.user.id}:${targetId}`;
    const existingDraft = await prisma.aIAgentMemory.findFirst({
      where: { companyId, scope: "CONVERSATION", key: draftKey },
      select: { id: true },
    });
    const payload = {
      draftResponse: response ?? {},
      timeSpentSeconds: Number(timeSpentSeconds) || 0,
      savedAt: new Date().toISOString(),
    };
    if (existingDraft) {
      await prisma.aIAgentMemory.update({
        where: { id: existingDraft.id },
        data: { content: "Activity draft progress", metadata: payload as any },
      });
    } else {
      await prisma.aIAgentMemory.create({
        data: {
          companyId,
          scope: "CONVERSATION",
          key: draftKey,
          content: "Activity draft progress",
          metadata: payload as any,
        },
      });
    }
    return formatResponse(true, payload, "Activity progress saved for resume", 200);
  }

  // Server-side authoritative lookup when activityId or lessonId is persisted
  let authoritativeActivity: LearningActivityDefinition | undefined = activity;
  const lookupId = activityId || activity?.id;

  if (lookupId && isValidObjectId(lookupId)) {
    const dbAct = await prisma.activity.findFirst({
      where: { id: lookupId, companyId },
      include: { activityType: { select: { slug: true, name: true } } },
    });
    if (dbAct) {
      authoritativeActivity = adaptLegacyActivityToUniversal(dbAct);
    }
  } else if (lessonId && lookupId) {
    const lessonActs = await getLessonAuthoredActivities(lessonId);
    const matched = lessonActs.find((a) => a.id === lookupId);
    if (matched) {
      authoritativeActivity = matched;
    }
  }

  if (!authoritativeActivity || !authoritativeActivity.type) {
    return formatResponse(false, null, "activity definition is required", 400);
  }

  const outcome = await recordActivityOutcome({
    companyId,
    userId: auth.user.id,
    contextType,
    activity: authoritativeActivity,
    response,
  });

  // Also record metadata if timeSpentSeconds/attemptsCount provided
  if (typeof timeSpentSeconds === "number" || typeof attemptsCount === "number") {
    const draftKey = `learning_draft:${auth.user.id}:${authoritativeActivity.id}`;
    await prisma.aIAgentMemory.deleteMany({
      where: { companyId, scope: "CONVERSATION", key: draftKey },
    }).catch(() => {});
  }

  return formatResponse(true, outcome, "Activity outcome recorded", 200);
});
