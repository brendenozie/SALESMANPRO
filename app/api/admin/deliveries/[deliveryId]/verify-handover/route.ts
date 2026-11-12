import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { DeliveryStatus } from "@prisma/client";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// POST /api/admin/deliveries/[deliveryId]/verify-handover
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ deliveryId: string }> | { deliveryId: string } }
) {
  try {
    const session = await getAuthSession();
    if (!session?.user) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const { deliveryId } = await Promise.resolve(context.params);
    const body = await req.json();
    const {
      otpCode,
      recipientName,
      recipientPhone,
      imageUrl,
      signatureUrl,
      notes,
      overrideReason,
    } = body;

    const delivery = await prisma.delivery.findUnique({
      where: { id: deliveryId },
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

    // Determine primary proof type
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
      actorId: session.user.id,
      actorName: session.user.name || "Store Admin",
      recipientName: recipientName || delivery.customerName || "Recipient",
      recipientPhone: recipientPhone || delivery.customerContact || undefined,
      signatureUrl,
      imageUrl,
      note: notes || (overrideReason ? `Verified with override: ${overrideReason}` : "Handover verified by OTP"),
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
  } catch (error: any) {
    console.error("[DELIVERY_VERIFY_HANDOVER_ERROR]", error);
    return json({ success: false, message: error.message || "Failed to verify handover" }, 500);
  }
}

