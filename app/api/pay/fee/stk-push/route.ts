import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { executeStkPush } from "@/lib/payments/mpesa";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { rateLimitAsync, TIER_LIMITS } from "@/lib/rate-limit";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const session = await getAuthSession().catch(() => null);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const allowed = await rateLimitAsync(
      `fee_stk:${ip}`,
      TIER_LIMITS.checkout.limit,
      TIER_LIMITS.checkout.windowMs,
    );
    if (!allowed) {
      return formatResponse(false, null, "Too many payment requests. Please try again shortly.", 429);
    }

    const body = await request.json().catch(() => ({}));
    const { code, phoneNumber, amount } = body;

    if (!code || typeof code !== "string") {
      return formatResponse(false, null, "Payment link code is required.", 400);
    }

    if (!phoneNumber || typeof phoneNumber !== "string") {
      return formatResponse(
        false,
        null,
        "A valid M-Pesa phone number is required.",
        400,
      );
    }

    const payAmount = Number(amount);
    if (isNaN(payAmount) || payAmount <= 0) {
      return formatResponse(
        false,
        null,
        "Please specify a valid payment amount greater than zero.",
        400,
      );
    }

    // 1. Fetch payment link
    const paymentLink = await prisma.schoolFeePaymentLink.findUnique({
      where: { code },
    });

    if (!paymentLink) {
      return formatResponse(
        false,
        null,
        "Fee payment link not found or has been deactivated.",
        404,
      );
    }

    if (paymentLink.status === "REVOKED") {
      return formatResponse(
        false,
        null,
        "This fee payment link has been revoked by the school administration.",
        403,
      );
    }

    if (paymentLink.expiresAt && new Date() > new Date(paymentLink.expiresAt)) {
      return formatResponse(
        false,
        null,
        "This payment link has expired. Please contact the school for a refreshed link.",
        410,
      );
    }

    // 2. Fetch fee record, student, and school details
    const [feeRecord, student, company] = await Promise.all([
      prisma.studentFeeRecord.findUnique({
        where: { id: paymentLink.studentFeeRecordId },
      }),
      prisma.student.findUnique({
        where: { id: paymentLink.studentId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNumber: true,
        },
      }),
      prisma.company.findUnique({
        where: { id: paymentLink.companyId },
        select: { id: true, name: true },
      }),
    ]);

    if (!feeRecord || !student || !company) {
      return formatResponse(
        false,
        null,
        "Linked student or school record was not found.",
        404,
      );
    }

    // 3. Compute current balance
    const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
    const totalDue = appliedItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    );
    const amountPaid = feeRecord.amountPaid || 0;
    const balance = Math.max(0, totalDue - amountPaid);

    if (balance <= 0) {
      return formatResponse(
        false,
        null,
        "This fee invoice is already fully cleared. No balance due.",
        400,
      );
    }

    const minAmount = paymentLink.minimumAmount || 10;
    if (payAmount < minAmount) {
      return formatResponse(
        false,
        null,
        `Minimum payment allowed is KES ${minAmount.toLocaleString()}.`,
        400,
      );
    }

    if (!paymentLink.allowPartial && payAmount < balance) {
      return formatResponse(
        false,
        null,
        `Partial payment is not enabled for this invoice. Full payment of KES ${balance.toLocaleString()} is required.`,
        400,
      );
    }

    // 4. Resolve M-Pesa Credentials (School-configured or Platform Daraja fallback)
    let mpesaCreds: any = undefined;
    try {
      const config = await resolvePaymentConfiguration({
        purpose: "STORE_CHECKOUT",
        provider: "MPESA",
        storeId: paymentLink.companyId,
      });
      if (config.mpesa) {
        mpesaCreds = config.mpesa;
      }
    } catch {
      // Falls back to platform default credentials in executeStkPush
    }

    // Format Account Reference: Max 12 characters alphanumeric
    const rawRef =
      student.admissionNumber ||
      `ADM${student.id.slice(-6)}`;
    const accountRef = rawRef.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toUpperCase();

    // Format Transaction Description: Max 32 characters
    const txDesc = `Fee ${student.admissionNumber || student.firstName}`.slice(0, 32);

    // 5. Execute Safaricom Daraja STK Push
    const result = await executeStkPush({
      phoneNumber,
      amount: Math.min(payAmount, balance),
      accountReference: accountRef,
      transactionDesc: txDesc,
      credentials: mpesaCreds,
    });

    if (result.ResponseCode === "0") {
      // Store checkout request ID on payment link for callback reconciliation
      await prisma.schoolFeePaymentLink.update({
        where: { id: paymentLink.id },
        data: {
          lastMpesaCheckoutId: result.CheckoutRequestID || result.MerchantRequestID,
          checkoutStartCount: { increment: 1 },
        },
      });

      return formatResponse(
        true,
        {
          checkoutRequestId: result.CheckoutRequestID,
          merchantRequestId: result.MerchantRequestID,
          customerMessage: result.CustomerMessage || "STK Push initiated. Please enter your PIN on your phone.",
          accountReference: accountRef,
          amount: Math.min(payAmount, balance),
        },
        "M-Pesa payment prompt sent to your phone. Enter your PIN to complete the fee payment.",
        200,
      );
    } else {
      return formatResponse(
        false,
        result,
        result.ResponseDescription || "M-Pesa rejected the STK Push request.",
        400,
      );
    }
  } catch (error: any) {
    console.error("[STK_PUSH_FEE_ERROR]", error);
    return formatResponse(
      false,
      null,
      error.message || "Failed to initiate M-Pesa payment. Please try again.",
      500,
    );
  }
}

