import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { etimsService } from "@/lib/etims/service";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const creditNoteSchema = z.object({
  originalInvoiceId: objectIdSchema,
  reason: z.string().trim().min(1, "Reason is required"),
  cashierName: z.string().trim().optional(),
});

/**
 * POST /api/admin/etims/credit-note
 * Issues an eTIMS Credit Note against an existing confirmed eTIMS invoice.
 */
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required.", 400);
      }

      const parsed = await parseJsonBody(req, creditNoteSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { originalInvoiceId, reason, cashierName } = parsed.data;

      const existingInvoice = await prisma.eTIMSInvoice.findFirst({
        where: { id: originalInvoiceId, companyId },
        select: { id: true },
      });

      if (!existingInvoice) {
        return formatResponse(false, null, "Original invoice not found.", 404);
      }

      const result = await etimsService.issueCreditNote({
        companyId,
        originalInvoiceId,
        reason,
        cashierName,
      });

      if (!result.success) {
        return formatResponse(false, null, result.error || "Failed to issue credit note.", 400);
      }

      return formatResponse(
        true,
        { creditNote: result.creditNote },
        "eTIMS Credit Note issued successfully.",
        201
      );
    } catch (error) {
      console.error("[ETIMS_CREDIT_NOTE_ERROR]", error);
      return formatResponse(false, null, "Internal credit note error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { originalInvoiceId: "eTIMSInvoice" } }
);
