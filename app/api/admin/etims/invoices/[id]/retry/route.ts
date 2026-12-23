import prisma from "@/server/db/prismadb";
import { etimsService } from "@/lib/etims/service";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

/**
 * POST /api/admin/etims/invoices/[id]/retry
 * Retries submission of a failed or pending eTIMS invoice.
 */
export const POST = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required.", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid Invoice ID is required.", 400);
      }

      const existingInvoice = await prisma.eTIMSInvoice.findFirst({
        where: { id, companyId },
        select: { id: true },
      });

      if (!existingInvoice) {
        return formatResponse(false, null, "Invoice not found.", 404);
      }

      if (!(await prisma.kraConfiguration.findUnique({ where: { companyId }, select: { id: true } }))) {
        return formatResponse(false, null, "Set up KRA eTIMS before sending invoices.", 400);
      }

      const result = await etimsService.retryInvoiceSubmission(id);

      return formatResponse(
        result.success,
        result,
        result.success
          ? "Invoice successfully confirmed by KRA eTIMS."
          : result.errorMessage || "Submission retry failed.",
        result.success ? 200 : 400
      );
    } catch (error) {
      console.error("[ETIMS_RETRY_ERROR]", error);
      return formatResponse(false, null, "Failed to retry invoice submission.", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "eTIMSInvoice" } }
);
