/**
 * app/api/super-admin/withdrawals/[id]/reject/route.ts
 *
 * Super Admin Action: Reject a store settlement withdrawal request.
 * Automatically releases reserved balance back into store's available balance in ledger.
 */

import { z } from "zod";
import { rejectWithdrawalRequest } from "@/lib/payments/ledgerService";
import { formatResponse } from "@/lib/formatResponse";
import { NotificationService } from "@/lib/notifications/notificationService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const rejectSchema = z.object({
  reason: z.string().trim().min(1, "A clear rejection reason is mandatory when declining a withdrawal request"),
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

      const parsed = await parseJsonBody(request, rejectSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { reason } = parsed.data;

      const result = await rejectWithdrawalRequest(id, context.user!.id, reason);

      // Notify Store Admin
      try {
        await NotificationService.publishEvent({
          title: "Settlement Withdrawal Rejected",
          message: `Your withdrawal request ${result.withdrawal.reference} was rejected. Reason: ${reason}. Reserved funds of KES ${result.withdrawal.amount.toLocaleString(
            "en-KE",
            { minimumFractionDigits: 2 }
          )} have been returned to your available balance.`,
          eventType: "WITHDRAWAL_REJECTED",
          severity: "WARNING",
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
        `Withdrawal request ${result.withdrawal.reference} was rejected and reserved funds were restored to store balance`
      );
    } catch (error) {
      console.error("[WITHDRAWAL_REJECT_ERROR]", error);
      return formatResponse(
        false,
        null,
        "Failed to reject withdrawal request",
        400
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
