import { formatResponse } from "@/lib/formatResponse";
import { getAccountsReceivable } from "@/lib/finance/financeService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const ar = await getAccountsReceivable(companyId);

      return formatResponse(true, ar, "Accounts Receivable data fetched successfully", 200);
    } catch (error) {
      console.error("Receivables fetch error:", error);
      return formatResponse(false, null, "Failed to fetch Accounts Receivable", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.reports"] }
);
