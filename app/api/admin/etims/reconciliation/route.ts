import { etimsService } from "@/lib/etims/service";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/**
 * GET /api/admin/etims/reconciliation
 * Reconciles company POS orders against eTIMS invoice submissions for a date range.
 */
export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required.", 400);
      }

      const { searchParams } = new URL(req.url);
      const startDateParam = searchParams.get("startDate");
      const endDateParam = searchParams.get("endDate");

      const startDate = startDateParam
        ? new Date(startDateParam)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // Default past 30 days
      const endDate = endDateParam ? new Date(endDateParam) : new Date();

      if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
        return formatResponse(false, null, "Invalid date parameter.", 400);
      }

      const summary = await etimsService.reconcileCompanySales(companyId, startDate, endDate);

      return formatResponse(true, summary, "Reconciliation completed successfully.", 200);
    } catch (error) {
      console.error("[ETIMS_RECON_ERROR]", error);
      return formatResponse(false, null, "Reconciliation error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);
