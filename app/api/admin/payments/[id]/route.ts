/**
 * app/api/admin/payments/[id]/route.ts
 *
 * Detailed Payment Drilldown API.
 * Provides comprehensive transaction audit trail, order items, and fee breakdown.
 * Enforces tenant security.
 */

import { getPaymentDetails } from "@/lib/payments/reportingService";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export const GET = withApiHandler(
  async (_request, context) => {
    try {
      const resolvedParams = await context.params;
      const paymentId = resolvedParams?.id;

      if (!paymentId || !isValidObjectId(paymentId)) {
        return formatResponse(false, null, "Valid payment ID is required", 400);
      }

      const isSuperAdmin = (context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

      const details = await getPaymentDetails(
        paymentId,
        context.companyId || null,
        isSuperAdmin
      );

      return formatResponse(true, details, "Payment details retrieved successfully");
    } catch (error: any) {
      if (error?.message?.includes("Forbidden")) {
        return formatResponse(false, null, "Forbidden", 403);
      }
      if (error?.message?.includes("not found")) {
        return formatResponse(false, null, "Payment not found", 404);
      }
      console.error("[STORE_PAYMENT_DETAIL_ERROR]", error);
      return formatResponse(false, null, "Failed to retrieve payment details", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { id: "payment", paymentId: "payment" } }
);
