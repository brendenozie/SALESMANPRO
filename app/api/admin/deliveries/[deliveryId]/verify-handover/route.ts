import { mayBypassHandoverPin, visibleDeliveries } from "@/lib/logistics/staffAccess";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { DeliveryStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit } from "@/lib/rate-limit";
import { lifecycleErrorStatus } from "@/lib/logistics/tenantGuards";
import { NO_PIN, PIN_PENDING } from "@/lib/logistics/shipmentView";
import { parseJsonBody } from "@/lib/api/parseBody";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const verifyHandoverSchema = z.object({
  otpCode: z.string().trim().optional().nullable(),
  recipientName: z.string().trim().optional().nullable(),
  recipientPhone: z.string().trim().optional().nullable(),
  imageUrl: z.string().trim().optional().nullable(),
  signatureUrl: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  overrideReason: z.string().trim().optional().nullable(),
});

// POST /api/admin/deliveries/[deliveryId]/verify-handover
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Company ID is required" }, 400);
      }

      const resolvedParams = await context.params;
      const deliveryId = resolvedParams?.deliveryId;
      if (!deliveryId || !isValidObjectId(deliveryId)) {
        return json({ success: false, message: "Valid delivery ID is required" }, 400);
      }

      const parsed = await parseJsonBody(req, verifyHandoverSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const {
        otpCode,
        recipientName,
        recipientPhone,
        imageUrl,
        signatureUrl,
        notes,
        overrideReason,
      } = parsed.data;

      const delivery = await prisma.delivery.findFirst({
        where: { id: deliveryId, companyId, AND: [visibleDeliveries(context)] },
        include: {
          proofs: true,
          CustomerOrders: true,
        },
      });

      if (!delivery) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      // 1. Verify Handover PIN when expectedOtp exists (unless explicit overrideReason is given)
      const existingOtpProof = delivery.proofs.find((p) => p.otpCode && p.notes === PIN_PENDING) || delivery.proofs.find((p) => p.otpCode);
      const expectedOtp = existingOtpProof?.otpCode;

      if (overrideReason && !mayBypassHandoverPin(context)) {
        return json({ success: false, message: "Ask a delivery manager to complete this without the PIN" }, 403);
      }
      // Four digits are quickly guessed without a limit.
      if (otpCode && !rateLimit(`handover-pin:${deliveryId}`, 6, 10 * 60_000)) {
        return json({ success: false, message: "Too many attempts. Wait ten minutes, or ask for a new PIN." }, 429);
      }
      if (!expectedOtp && !overrideReason && !mayBypassHandoverPin(context)) {
        return json({ success: false, message: "This delivery has no PIN. Ask a delivery manager to issue one." }, 409);
      }
      if (expectedOtp && !overrideReason) {
        if (!otpCode || otpCode.trim() !== expectedOtp.trim()) {
          return json(
            {
              success: false,
              message: "Invalid or missing Handover PIN. Please confirm the 4-digit code with recipient.",
            },
            400
          );
        }
      }

      const proofType: any = signatureUrl
        ? "SIGNATURE"
        : imageUrl
        ? "PHOTO"
        : "OTP";

      // 2. Transition Delivery Status to DELIVERED atomically
      // If we are updating an existing OTP proof below, skip duplicate proof creation inside transitionDeliveryStatus
      const updatedDelivery = await transitionDeliveryStatus({
        deliveryId,
        nextStatus: "DELIVERED" as DeliveryStatus,
        actorId: context.user!.id,
        actorName: context.user?.name || "Store Admin",
        recipientName: recipientName || delivery.customerName || "Recipient",
        recipientPhone: recipientPhone || delivery.customerContact || undefined,
        signatureUrl: signatureUrl || undefined,
        imageUrl: imageUrl || undefined,
        // Proof requirement is satisfied by the verified OTP (or an explicit, audited override)
        skipProofCheck: Boolean(existingOtpProof || overrideReason),
        // Only let the lifecycle create a proof row when there is no pre-issued OTP proof to update
        ...(existingOtpProof
          ? { recipientName: undefined, signatureUrl: undefined, imageUrl: undefined }
          : {}),
        note:
          notes ||
          (overrideReason ? `Verified with override: ${overrideReason}` : "Handover verified by OTP"),
      });

      // 3. Update the pre-issued OTP proof. When no OTP proof existed, transitionDeliveryStatus
      //    already recorded a single proof row inside its transaction (recipientName is always passed),
      //    so we only read it back instead of inserting a duplicate.
      let proofRecord: any = null;
      if (existingOtpProof) {
        proofRecord = await prisma.deliveryProof.update({
          where: { id: existingOtpProof.id },
          data: {
            type: proofType,
            signatureUrl: signatureUrl || null,
            imageUrl: imageUrl || null,
            recipientName: recipientName || delivery.customerName || "Recipient",
            recipientPhone: recipientPhone || delivery.customerContact || null,
            // The record says how it was really confirmed.
            notes: overrideReason ? `${NO_PIN}${overrideReason}` : "VERIFIED_HANDOVER",
            createdAt: new Date(),
          },
        });
      } else {
        proofRecord = await prisma.deliveryProof.findFirst({
          where: { deliveryId },
          orderBy: { createdAt: "desc" },
        });
      }

      return json({
        success: true,
        message: "Delivery handover successfully verified and marked as DELIVERED",
        delivery: updatedDelivery,
        proof: proofRecord,
      });
    } catch (error: any) {
      const status = lifecycleErrorStatus(error);
      if (status === 500) console.error("[DELIVERY_VERIFY_HANDOVER_ERROR]", error);
      return json({ success: false, message: status === 500 ? "Failed to verify handover" : error.message }, status);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "orders.process"], companyRecords: { deliveryId: "delivery" } }
);
