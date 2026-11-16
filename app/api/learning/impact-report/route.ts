import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { generateWeeklyLearningImpactReport } from "@/lib/learning-engine/learningImpactService";
import { LearningContextType } from "@/lib/learning-engine/engagementAndMasteryService";

const REPORT_ROLES = new Set([
  "SUPER_ADMIN",
  "ADMIN",
  "EDUCATOR",
  "TEACHER",
  "TUTOR",
  "LECTURER",
  "HEADTEACHER",
  "PRINCIPAL",
  "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD",
]);

export const GET = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const roleUpper = String(auth.user.role || "").toUpperCase();
  if (!REPORT_ROLES.has(roleUpper)) {
    return formatResponse(false, null, "Educator or administrator role required", 403);
  }

  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");
  const contextType = (searchParams.get("contextType") || "SCHOOL") as LearningContextType;

  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  if (
    roleUpper !== "SUPER_ADMIN" &&
    auth.user.companyId &&
    auth.user.companyId !== companyId
  ) {
    return formatResponse(false, null, "Cross-tenant report access denied", 403);
  }

  const report = await generateWeeklyLearningImpactReport(companyId, contextType);
  return formatResponse(true, report, "Weekly learning-impact report generated", 200);
});
