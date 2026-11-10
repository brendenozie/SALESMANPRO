/**
 * app/api/admin/whatsapp/settings/topup/route.ts
 *
 * WhatsApp AI Credit Top-Up Endpoint.
 * Authoritatively uses SalesmanPro Platform Default M-Pesa credentials
 * via resolvePaymentConfiguration(purpose: "AI_CREDIT_TOPUP").
 */

import { NextRequest, NextResponse } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { requireWhatsAppAdmin, unauthorizedResponse } from "@/lib/whatsapp/adminAuth";
import prisma from "@/server/db/prismadb";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { executeStkPush } from "@/lib/payments/mpesa";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireWhatsAppAdmin(req);
    const body = await req.json();
    const companyId = auth.companyId;

    const { packageId, customCredits, phone, amountKes, credits } = body;
    const creditsToAdd = Number(credits || customCredits || 10000);
    const normalizedPhone = normalizePhoneNumber(phone);

    if (!normalizedPhone || normalizedPhone.length < 12) {
      return formatResponse(
        false,
        null,
        "Valid Safaricom M-Pesa phone number required (e.g. 2547XXXXXXXX or 2541XXXXXXXX)",
        400
      );
    }

    if (creditsToAdd <= 0) {
      return formatResponse(false, null, "Invalid credit amount requested", 400);
    }

    // Nominal rate calculation if amountKes is not explicitly provided
    const calculatedKes = amountKes ? Number(amountKes) : Math.max(10, Math.round(creditsToAdd * 0.04));
    const internalReference = `AICRED-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // 1. Create PENDING transaction record
    const pendingTx = await prisma.aICreditTransaction.create({
      data: {
        companyId,
        userId: auth.userId,
        amount: creditsToAdd,
        type: "PURCHASE",
        status: "PENDING",
        description: `Purchasing WhatsApp AI Credits (${creditsToAdd.toLocaleString()} Credits) - Awaiting Payment`,
        referenceId: internalReference,
        metadata: {
          packageId: packageId || "custom",
          creditsRequested: creditsToAdd,
          amountKes: calculatedKes,
          paymentMethod: "MPESA",
          initiatedAt: new Date().toISOString(),
        },
      },
    });

    // 2. Resolve Platform Default M-Pesa Credentials (SalesmanPro Master)
    const resolved = await resolvePaymentConfiguration({
      purpose: "AI_CREDIT_TOPUP",
      provider: "MPESA",
      storeId: companyId,
    });

    const stkResult = await executeStkPush({
      phoneNumber: normalizedPhone,
      amount: calculatedKes,
      accountReference: internalReference.substring(0, 12),
      transactionDesc: `AI Credits (${creditsToAdd})`.substring(0, 32),
      credentials: resolved.credentials as any,
    });

    const checkoutRequestId = stkResult.CheckoutRequestID || stkResult.MerchantRequestID;

    if (checkoutRequestId) {
      await prisma.aICreditTransaction.update({
        where: { id: pendingTx.id },
        data: {
          referenceId: checkoutRequestId,
          idempotencyKey: checkoutRequestId,
          metadata: {
            ...((pendingTx.metadata as any) || {}),
            checkoutRequestId,
            merchantRequestId: stkResult.MerchantRequestID,
            internalReference,
            phone: normalizedPhone,
          },
        },
      });
    }

    return formatResponse(
      true,
      {
        checkoutRequestId,
        referenceId: internalReference,
        amount: calculatedKes,
        credits: creditsToAdd,
        phone: normalizedPhone,
      },
      `M-Pesa STK push of KES ${calculatedKes.toLocaleString()} sent to ${normalizedPhone}. Enter your PIN to complete credit purchase.`,
      200
    );
  } catch (error: any) {
    console.error("[WHATSAPP_TOPUP_ERROR]", error);
    return unauthorizedResponse(error);
  }
}
