import { formatResponse } from "@/lib/formatResponse";
import { getAccountsPayable } from "@/lib/finance/financeService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const ap = await getAccountsPayable(companyId);

      return formatResponse(true, ap, "Accounts Payable data fetched successfully", 200);
    } catch (error) {
      console.error("Payables fetch error:", error);
      return formatResponse(false, null, "Failed to fetch Accounts Payable", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);
