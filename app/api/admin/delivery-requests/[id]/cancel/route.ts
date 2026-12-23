import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { DispatchEngine } from "@/lib/dispatch/dispatchEngine";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const cancelSchema = z.object({
  reason: z.string().trim().optional(),
});

// POST /api/admin/delivery-requests/[id]/cancel
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Company ID is required" }, 400);
      }

      const resolvedParams = await context.params;
      const deliveryRequestId = resolvedParams?.id;
      if (!deliveryRequestId || !isValidObjectId(deliveryRequestId)) {
        return json({ success: false, message: "Valid delivery request ID is required" }, 400);
      }

      const parsed = await parseJsonBody(req, cancelSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const reason = parsed.data.reason || "Cancelled by store administrator";

      const request = await prisma.deliveryRequest.findFirst({
        where: { id: deliveryRequestId, companyId },
        select: { id: true },
      });

      if (!request) {
        return json({ success: false, message: "Delivery request not found" }, 404);
      }

      await DispatchEngine.cancelRequest(
        deliveryRequestId,
        "STORE",
        context.user!.id,
        reason
      );

      return json({
        success: true,
        message: "Delivery request cancelled successfully.",
      });
    } catch (error) {
      console.error("[ADMIN_CANCEL_DELIVERY_REQUEST_ERROR]", error);
      return json({ success: false, message: "Failed to cancel request" }, 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { id: "deliveryRequest", deliveryRequestId: "deliveryRequest" } }
);
