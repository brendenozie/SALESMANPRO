import { formatResponse } from "@/lib/formatResponse";
import { getCashFlowStatement } from "@/lib/finance/financeService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);
      const startDate = searchParams.get("startDate");
      const endDate = searchParams.get("endDate");

      const cashFlow = await getCashFlowStatement(companyId, { startDate, endDate });

      return formatResponse(true, cashFlow, "Cash Flow statement generated successfully", 200);
    } catch (error) {
      console.error("Cash flow error:", error);
      return formatResponse(false, null, "Failed to generate Cash Flow statement", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.reports"] }
);
