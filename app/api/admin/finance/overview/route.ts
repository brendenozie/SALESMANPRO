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

      // Parallelize calculations for high speed, isolating section failures
      const results = await Promise.allSettled([
        getIncomeStatement(targetCompanyId, filter),
        getCashFlowStatement(targetCompanyId, filter),
        getAccountsReceivable(targetCompanyId),
        getAccountsPayable(targetCompanyId),
        getInventoryValuation(targetCompanyId),
        getTaxReport(targetCompanyId, filter),
        getAttentionItems(targetCompanyId),
      ]);

      const sectionNames = ["pnl", "cashFlow", "receivables", "payables", "inventory", "tax", "attentionItems"];
      const rejectedCount = results.filter((r) => r.status === "rejected").length;
      results.forEach((r, idx) => {
        if (r.status === "rejected") {
          console.error(`Finance overview section '${sectionNames[idx]}' failed:`, r.reason);
        }
      });

      if (rejectedCount === results.length) {
        return formatResponse(false, null, "Failed to load financial overview", 500);
      }

      const [pnlRes, cashFlowRes, arRes, apRes, inventoryRes, taxRes, attentionRes] = results;

      return formatResponse(
        true,
        {
          pnl: pnlRes.status === "fulfilled" ? pnlRes.value : null,
          cashFlow: cashFlowRes.status === "fulfilled" ? cashFlowRes.value : null,
          receivables: arRes.status === "fulfilled" ? arRes.value : null,
          payables: apRes.status === "fulfilled" ? apRes.value : null,
          inventory: inventoryRes.status === "fulfilled" ? inventoryRes.value : null,
          tax: taxRes.status === "fulfilled" ? taxRes.value : null,
          attentionItems: attentionRes.status === "fulfilled" ? attentionRes.value : [],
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
