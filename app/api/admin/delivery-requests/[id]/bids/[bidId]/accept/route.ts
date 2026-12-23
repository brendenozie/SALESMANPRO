import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { DispatchEngine } from "@/lib/dispatch/dispatchEngine";
import { DeliveryNotificationAdapter } from "@/lib/notifications/deliveryNotificationAdapter";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// POST /api/admin/delivery-requests/[id]/bids/[bidId]/accept
export const POST = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Company ID is required" }, 400);
      }

      const resolvedParams = await context.params;
      const deliveryRequestId = resolvedParams?.id;
      const bidId = resolvedParams?.bidId;

      if (!deliveryRequestId || !isValidObjectId(deliveryRequestId) || !bidId || !isValidObjectId(bidId)) {
        return json({ success: false, message: "Valid delivery request ID and bid ID are required" }, 400);
      }

      const request = await prisma.deliveryRequest.findFirst({
        where: { id: deliveryRequestId, companyId },
        include: { bids: { where: { id: bidId }, include: { riderProfile: true } } },
      });

      if (!request) {
        return json({ success: false, message: "Delivery request not found" }, 404);
      }

      const targetBid = request.bids[0];
      if (!targetBid) {
        return json({ success: false, message: "Bid not found" }, 404);
      }

      // Call atomic bid acceptance in DispatchEngine
      const { assignment } = await DispatchEngine.acceptBid(
        deliveryRequestId,
        bidId,
        request.companyId
      );

      // Notify rider that their bid was accepted
      await DeliveryNotificationAdapter.notifyRiderBidAccepted({
        riderUserId: targetBid.riderProfile.userId,
        agreedFee: targetBid.proposedFee,
        pickupAddress: request.pickupAddress,
        trackingNumber: request.trackingNumber,
        deliveryRequestId,
      });

      return json({
        success: true,
        message: `Bid of KSH ${targetBid.proposedFee} accepted. Rider ${targetBid.riderProfile.fullName} has been assigned.`,
        assignment,
      });
    } catch (error) {
      console.error("[ADMIN_ACCEPT_BID_ERROR]", error);
      return json({ success: false, message: "Failed to accept bid" }, 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { id: "deliveryRequest", deliveryRequestId: "deliveryRequest", bidId: "deliveryBid" } }
);
