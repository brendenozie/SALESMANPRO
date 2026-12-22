/**
 * app/api/super-admin/withdrawals/[id]/approve/route.ts
 *
 * Super Admin Action: Approve a store settlement withdrawal request.
 * Transitions status from REQUESTED/UNDER_REVIEW to APPROVED.
 */

import { z } from "zod";
import { approveWithdrawalRequest } from "@/lib/payments/ledgerService";
import { PayoutBlockedError } from "@/lib/orders/payoutEligibility";
import { formatResponse } from "@/lib/formatResponse";
import { NotificationService } from "@/lib/notifications/notificationService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const approveSchema = z.object({
  notes: z.string().trim().optional(),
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

      const parsed = await parseJsonBody(request, approveSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const updated = await approveWithdrawalRequest(id, context.user!.id, parsed.data.notes);

      // Notify Store Admin
      try {
        await NotificationService.publishEvent({
          title: "Settlement Withdrawal Approved",
          message: `Your withdrawal request ${updated.reference} for KES ${updated.netPayout.toLocaleString(
            "en-KE",
            { minimumFractionDigits: 2 }
          )} has been approved and is queued for payout execution.`,
          eventType: "WITHDRAWAL_APPROVED",
          severity: "INFO",
          companyId: updated.companyId,
          actionUrl: `/admin/${updated.company?.slug || "store"}/payments?tab=withdrawals`,
          resourceType: "WithdrawalRequest",
          resourceId: updated.id,
          recipientPolicy: {
            type: "COMPANY_ADMINS",
          },
        });
      } catch (notifErr) {
        console.warn("[NOTIFICATION_DISPATCH_WARNING]", notifErr);
      }

      return formatResponse(
        true,
        updated,
        `Withdrawal request ${updated.reference} approved successfully`
      );
    } catch (error) {
      if (error instanceof PayoutBlockedError) {
        return formatResponse(false, null, error.message, error.status);
      }
      console.error("[WITHDRAWAL_APPROVE_ERROR]", error);
      return formatResponse(
        false,
        null,
        "Failed to approve withdrawal request",
        400
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
