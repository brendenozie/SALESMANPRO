import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getTrainerPayoutSummary } from "@/server/services/fitnessService";

export const GET = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }
    const { searchParams } = new URL(request.url);
    const daysBack = Math.max(1, parseInt(searchParams.get("daysBack") || "30", 10) || 30);
    const summary = await getTrainerPayoutSummary(companyId, daysBack);
    return formatResponse(true, summary, "Trainer payout summary retrieved", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["payroll.view", "payroll.manage", "finance.view"] }
);
