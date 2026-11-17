import { formatResponse } from "@/lib/formatResponse";
import { getAccountsReceivable } from "@/lib/finance/financeService";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;

    const ar = await getAccountsReceivable(auth.companyId);

    return formatResponse(true, ar, "Accounts Receivable data fetched successfully", 200);
  } catch (error: any) {
    console.error("Receivables fetch error:", error);
    return formatResponse(false, null, error?.message || "Failed to fetch Accounts Receivable", 500);
  }
}
