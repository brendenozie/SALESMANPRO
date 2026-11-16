import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import {
  getAdaptiveRecommendations,
  LearningContextType,
  recordActivityOutcome,
} from "@/lib/learning-engine/engagementAndMasteryService";
import { LearningActivityDefinition } from "@/lib/learning-engine/activityEngine";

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

export const POST = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const body = await request.json();
  const {
    companyId,
    contextType = "ONLINE_COURSE",
    activity,
    response,
  }: {
    companyId?: string;
    contextType?: LearningContextType;
    activity?: LearningActivityDefinition;
    response?: any;
  } = body;

  if (!companyId || !activity || !activity.type) {
    return formatResponse(false, null, "companyId and activity definition are required", 400);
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
