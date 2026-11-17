import { formatResponse } from "@/lib/formatResponse";
import { getIncomeStatement } from "@/lib/finance/financeService";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;

    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const pnl = await getIncomeStatement(auth.companyId, { startDate, endDate });

    return formatResponse(true, pnl, "Income Statement generated successfully", 200);
  } catch (error: any) {
    console.error("Income statement error:", error);
    return formatResponse(false, null, error?.message || "Failed to generate Income Statement", 500);
  }
}
