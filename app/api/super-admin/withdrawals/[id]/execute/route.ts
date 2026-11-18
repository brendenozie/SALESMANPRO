/**
 * app/api/super-admin/withdrawals/[id]/execute/route.ts
 *
 * Super Admin Action: Execute / Confirm Payout Disbursement.
 * Validates payout confirmation reference, releases reserved liability,
 * marks withdrawal status as PAID, and registers immutable ledger completion.
 */

import { z } from "zod";
import { executeWithdrawalPayout } from "@/lib/payments/ledgerService";
import { formatResponse } from "@/lib/formatResponse";
import { NotificationService } from "@/lib/notifications/notificationService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const executeSchema = z.object({
  providerReference: z
    .string()
    .trim()
    .min(1, "External payment reference / transfer receipt code is required to execute settlement payout"),
  notes: z.string().trim().optional(),
  providerResponse: z.any().optional(),
});

export const POST = withApiHandler(
  async (request, context: any) => {
    const companyId = context.companyId || context.user?.companyId;
    try {
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid withdrawal ID is required", 400);
      }

      const parsed = await parseJsonBody(request, executeSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { providerReference, notes, providerResponse } = parsed.data;

      const result = await executeWithdrawalPayout(id, context.user!.id, {
        providerReference,
        notes,
        providerResponse,
      });

      // Notify Store Admin
      try {
        await NotificationService.publishEvent({
          title: "Settlement Payout Completed",
          message: `Settlement payout for request ${result.withdrawal.reference} (KES ${result.withdrawal.netPayout.toLocaleString(
            "en-KE",
            { minimumFractionDigits: 2 }
          )}) has been sent. Transaction Receipt: ${providerReference}`,
          eventType: "WITHDRAWAL_PAID",
          severity: "INFO",
          companyId: result.withdrawal.companyId,
          actionUrl: `/admin/store/payments?tab=withdrawals`,
          resourceType: "WithdrawalRequest",
          resourceId: result.withdrawal.id,
          recipientPolicy: {
            type: "COMPANY_ADMINS",
          },
        });
      } catch (notifErr) {
        console.warn("[NOTIFICATION_DISPATCH_WARNING]", notifErr);
      }

      return formatResponse(
        true,
        result,
        `Payout for withdrawal ${result.withdrawal.reference} confirmed successfully with reference ${providerReference}`
      );
    } catch (error) {
      console.error("[WITHDRAWAL_EXECUTE_ERROR]", error);
      return formatResponse(
        false,
        null,
        "Failed to execute payout disbursement",
        400
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
