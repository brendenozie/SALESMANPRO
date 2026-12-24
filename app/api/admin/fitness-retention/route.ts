import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getAtRiskMembers, sendWinBackCampaign } from "@/server/services/fitnessService";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const winBackSchema = z.object({
  consumerIds: z.array(z.string().min(1)).min(1),
});

export const GET = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }
    const { searchParams } = new URL(request.url);
    const inactiveDays = Math.max(1, parseInt(searchParams.get("inactiveDays") || "14", 10) || 14);
    const members = await getAtRiskMembers(companyId, inactiveDays);
    return formatResponse(true, members, "At-risk members retrieved", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
);

export const POST = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }
    const parsed = await parseJsonBody(request, winBackSchema);
    if (!parsed.success) return parsed.response;

    const result = await sendWinBackCampaign(companyId, parsed.data.consumerIds);
    return formatResponse(true, result, `${result.sentCount} of ${result.targeted} messages were sent`, 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
