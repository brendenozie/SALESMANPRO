import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { DispatchEngine } from "@/lib/dispatch/dispatchEngine";
import { DeliveryRequestStatus } from "@prisma/client";
import { DeliveryNotificationAdapter } from "@/lib/notifications/deliveryNotificationAdapter";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// POST /api/rider/deliveries/[id]/step: Transition active delivery step
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const { id: deliveryRequestId } = await Promise.resolve(params);
    if (!isValidObjectId(deliveryRequestId)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const nextStatus = body.nextStatus || body.step;
    const proof = body.proof || (body.confirmationCode ? {
      type: "OTP",
      otpCode: body.confirmationCode,
      notes: body.proofNotes,
    } : undefined);

    if (!nextStatus) {
      return json({ success: false, message: "nextStatus or step is required" }, 400);
    }

    const rider = await prisma.riderProfile.findUnique({
      where: { userId: session.user.id },
      select: { id: true, fullName: true, userId: true, verificationStatus: true },
    });

    if (!rider) {
      return json({ success: false, message: "Rider profile not found." }, 404);
    }

    if (rider.verificationStatus !== "APPROVED") {
      return json({ success: false, message: "Only approved riders can update delivery steps." }, 403);
    }

    // Call state machine advance
    const result = await DispatchEngine.advanceDeliveryStep(
      deliveryRequestId,
      rider.id,
      nextStatus as DeliveryRequestStatus,
      proof
    );

    // If delivery is completed, send completion notifications
    if (nextStatus === DeliveryRequestStatus.COMPLETED || nextStatus === DeliveryRequestStatus.DELIVERED) {
      const completedReq = await prisma.deliveryRequest.findUnique({
        where: { id: deliveryRequestId },
        include: { assignment: true },
      });

      if (completedReq && completedReq.assignment) {
        await DeliveryNotificationAdapter.notifyDeliveryCompleted({
          companyId: completedReq.companyId,
          riderUserId: session.user.id,
          riderName: rider.fullName,
          trackingNumber: completedReq.trackingNumber,
          netEarning: completedReq.assignment.netRiderEarning,
        });
      }
    }

    return json({
      success: true,
      message: `Delivery updated to ${nextStatus}`,
      status: result.status,
    });
  } catch (error: any) {
    console.error("[RIDER_ADVANCE_STEP_ERROR]", error);
    return json({ success: false, message: error.message || "Failed to update delivery step" }, 400);
  }
}
