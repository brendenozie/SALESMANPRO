import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { rateLimitAsync, TIER_LIMITS } from "@/lib/rate-limit";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await getAuthSession().catch(() => null);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const allowed = await rateLimitAsync(
      `fee_status:${ip}`,
      TIER_LIMITS.standard.limit,
      TIER_LIMITS.standard.windowMs,
    );
    if (!allowed) {
      return formatResponse(false, null, "Too many status requests. Please try again shortly.", 429);
    }

    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const checkoutRequestId = searchParams.get("checkoutRequestId");

    if (!code) {
      return formatResponse(false, null, "Payment link code is required.", 400);
    }

    const paymentLink = await prisma.schoolFeePaymentLink.findUnique({
      where: { code },
    });

    if (!paymentLink) {
      return formatResponse(false, null, "Payment link not found.", 404);
    }

    const feeRecord = await prisma.studentFeeRecord.findUnique({
      where: { id: paymentLink.studentFeeRecordId },
    });

    if (!feeRecord) {
      return formatResponse(false, null, "Student fee record not found.", 404);
    }

    const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
    const totalDue = appliedItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    );
    const amountPaid = feeRecord.amountPaid || 0;
    const balance = Math.max(0, totalDue - amountPaid);

    const payments = (feeRecord.payments as any[]) || [];

    // Check if the specific checkout request ID was reconciled
    const matchingPayment = checkoutRequestId
      ? payments.find(
          (p) =>
            p.checkoutRequestId === checkoutRequestId ||
            p.reference === checkoutRequestId ||
            p.receiptNumber === paymentLink.lastPaymentReceipt,
        )
      : payments[payments.length - 1];

    if (
      matchingPayment ||
      (paymentLink.lastMpesaCheckoutId === checkoutRequestId &&
        paymentLink.lastPaymentReceipt)
    ) {
      return formatResponse(
        true,
        {
          status: "COMPLETED",
          receiptNumber:
            matchingPayment?.receiptNumber ||
            paymentLink.lastPaymentReceipt ||
            "CONFIRMED",
          amountPaid: matchingPayment?.amount || amountPaid,
          totalAmountPaid: amountPaid,
          balance,
          isFullyPaid: balance <= 0,
          paidAt:
            matchingPayment?.recordedAt ||
            paymentLink.lastPaymentDate ||
            new Date().toISOString(),
        },
        "Payment successfully verified and credited.",
        200,
      );
    }

    // Check if link notes indicate failure or cancellation
    if (
      paymentLink.notes &&
      checkoutRequestId &&
      paymentLink.notes.includes(checkoutRequestId) &&
      paymentLink.notes.includes("FAILED")
    ) {
      return formatResponse(
        true,
        {
          status: "FAILED",
          reason: "Payment was cancelled or failed by the M-Pesa network.",
          balance,
        },
        "Payment not completed.",
        200,
      );
    }

    return formatResponse(
      true,
      {
        status: "PENDING",
        checkoutRequestId,
        balance,
        amountPaid,
      },
      "Awaiting M-Pesa confirmation.",
      200,
    );
  } catch (error: any) {
    console.error("[FEE_PAYMENT_STATUS_ERROR]", error);
    return formatResponse(
      false,
      null,
      "Failed to check payment status.",
      500,
    );
  }
}

