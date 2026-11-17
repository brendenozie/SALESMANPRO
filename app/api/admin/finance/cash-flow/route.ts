import { formatResponse } from "@/lib/formatResponse";
import { getCashFlowStatement } from "@/lib/finance/financeService";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;

    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const cashFlow = await getCashFlowStatement(auth.companyId, { startDate, endDate });

    return formatResponse(true, cashFlow, "Cash Flow statement generated successfully", 200);
  } catch (error: any) {
    console.error("Cash flow error:", error);
    return formatResponse(false, null, error?.message || "Failed to generate Cash Flow statement", 500);
  }
}
