import { formatResponse } from "@/lib/formatResponse";
import {
  getIncomeStatement,
  getCashFlowStatement,
  getAccountsReceivable,
  getAccountsPayable,
  getInventoryValuation,
  getTaxReport,
  getAttentionItems,
} from "@/lib/finance/financeService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const targetCompanyId = context.companyId;
      if (!targetCompanyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);
      const startDate = searchParams.get("startDate");
      const endDate = searchParams.get("endDate");

      const filter = { startDate, endDate };

      // Parallelize calculations for high speed
      const [
        pnl,
        cashFlow,
        ar,
        ap,
        inventory,
        tax,
        attentionItems,
      ] = await Promise.all([
        getIncomeStatement(targetCompanyId, filter),
        getCashFlowStatement(targetCompanyId, filter),
        getAccountsReceivable(targetCompanyId),
        getAccountsPayable(targetCompanyId),
        getInventoryValuation(targetCompanyId),
        getTaxReport(targetCompanyId, filter),
        getAttentionItems(targetCompanyId),
      ]);

      return formatResponse(
        true,
        {
          pnl,
          cashFlow,
          receivables: ar,
          payables: ap,
          inventory,
          tax,
          attentionItems,
        },
        "Financial overview loaded successfully",
        200
      );
    } catch (error) {
      console.error("Finance overview error:", error);
      return formatResponse(false, null, "Failed to load financial overview", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.reports"] }
);
