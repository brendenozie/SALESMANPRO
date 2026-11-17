import { formatResponse } from "@/lib/formatResponse";
import { getAccountsPayable } from "@/lib/finance/financeService";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;

    const ap = await getAccountsPayable(auth.companyId);

    return formatResponse(true, ap, "Accounts Payable data fetched successfully", 200);
  } catch (error: any) {
    console.error("Payables fetch error:", error);
    return formatResponse(false, null, error?.message || "Failed to fetch Accounts Payable", 500);
  }
}
