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
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;

    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const targetCompanyId = auth.companyId;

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
  } catch (error: any) {
    console.error("Finance overview error:", error);
    return formatResponse(false, null, error?.message || "Failed to load financial overview", 500);
  }
}
