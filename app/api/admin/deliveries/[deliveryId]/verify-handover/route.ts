import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { DeliveryStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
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
      if ("error" in parsed) {
        return parsed.error;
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
        where: { id: deliveryId, companyId },
        include: {
          proofs: true,
          CustomerOrders: true,
        },
      });

      if (!delivery) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      // 1. Verify Handover PIN if provided or check against existing OTP
      const existingOtpProof = delivery.proofs.find((p) => p.otpCode);
      const expectedOtp = existingOtpProof?.otpCode;

      if (expectedOtp && otpCode && !overrideReason) {
        if (otpCode.trim() !== expectedOtp.trim()) {
          return json(
            {
              success: false,
              message: "Invalid Handover PIN. Please confirm the 4-digit code with recipient.",
            },
            400
          );
        }
      }

      const proofType: any = signatureUrl
        ? "SIGNATURE"
        : imageUrl
        ? "PHOTO"
        : otpCode
        ? "OTP"
        : "NOTE";

      // 2. Transition Delivery Status to DELIVERED atomically
      const updatedDelivery = await transitionDeliveryStatus({
        deliveryId,
        nextStatus: "DELIVERED" as DeliveryStatus,
        actorId: context.user!.id,
        actorName: context.user?.name || "Store Admin",
        recipientName: recipientName || delivery.customerName || "Recipient",
        recipientPhone: recipientPhone || delivery.customerContact || undefined,
        signatureUrl: signatureUrl || undefined,
        imageUrl: imageUrl || undefined,
        note:
          notes ||
          (overrideReason ? `Verified with override: ${overrideReason}` : "Handover verified by OTP"),
      });

      // 3. Upsert / update DeliveryProof
      let proofRecord;
      if (existingOtpProof) {
        proofRecord = await prisma.deliveryProof.update({
          where: { id: existingOtpProof.id },
          data: {
            type: proofType,
            signatureUrl: signatureUrl || null,
            imageUrl: imageUrl || null,
            recipientName: recipientName || delivery.customerName || "Recipient",
            recipientPhone: recipientPhone || delivery.customerContact || null,
            notes: "VERIFIED_HANDOVER",
            createdAt: new Date(),
          },
        });
      } else {
        proofRecord = await prisma.deliveryProof.create({
          data: {
            deliveryId,
            type: proofType,
            otpCode: otpCode || null,
            signatureUrl: signatureUrl || null,
            imageUrl: imageUrl || null,
            recipientName: recipientName || delivery.customerName || "Recipient",
            recipientPhone: recipientPhone || delivery.customerContact || null,
            notes: "VERIFIED_HANDOVER",
          },
        });
      }

      return json({
        success: true,
        message: "Delivery handover successfully verified and marked as DELIVERED",
        delivery: updatedDelivery,
        proof: proofRecord,
      });
    } catch (error) {
      console.error("[DELIVERY_VERIFY_HANDOVER_ERROR]", error);
      return json({ success: false, message: "Failed to verify handover" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
