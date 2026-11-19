import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import {
  getAdaptiveRecommendations,
  LearningContextType,
  recordActivityOutcome,
  updateLearnerWeeklyGoal,
} from "@/lib/learning-engine/engagementAndMasteryService";
import { LearningActivityDefinition } from "@/lib/learning-engine/activityEngine";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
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
    response,
  }: {
    companyId?: string;
    contextType?: LearningContextType;
    action?: string;
    weeklyGoalLessons?: number;
    activity?: LearningActivityDefinition;
    response?: any;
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

  if (!activity || !activity.type) {
    return formatResponse(false, null, "activity definition is required", 400);
  }

  const outcome = await recordActivityOutcome({
    companyId,
    userId: auth.user.id,
    contextType,
    activity,
    response,
  });

  return formatResponse(true, outcome, "Activity outcome recorded", 200);
});
