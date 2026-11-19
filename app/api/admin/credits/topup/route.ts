/**
 * app/api/admin/credits/topup/route.ts
 *
 * Store Admin Credit Top-Up Endpoint.
 * Resolves SalesmanPro Platform Default M-Pesa credentials via resolvePaymentConfiguration
 * with purpose: "AI_CREDIT_TOPUP" and ownership: "PLATFORM".
 */

import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import prisma from "@/server/db/prismadb";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { executeStkPush } from "@/lib/payments/mpesa";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;

          const { packageId, customCredits, phoneNumber, phone, amountKes, credits } = body;
          const creditsToAdd = Number(credits || customCredits || 10000);
          const rawPhone = phoneNumber || phone;
          const normalizedPhone = normalizePhoneNumber(rawPhone);

          if (!normalizedPhone || normalizedPhone.length < 12) {
            return NextResponse.json(
              { success: false, error: "Valid Safaricom M-Pesa phone number required (e.g. 2547XXXXXXXX or 2541XXXXXXXX)" },
              { status: 400 }
            );
          }

          if (!Number.isFinite(creditsToAdd) || creditsToAdd <= 0) {
            return NextResponse.json({ success: false, error: "Invalid credit amount requested" }, { status: 400 });
          }

          const calculatedKes = amountKes ? Number(amountKes) : Math.max(10, Math.round(creditsToAdd * 0.04));
          const internalReference = `AICRED-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

              // 1. Create PENDING transaction record
              const pendingTx = await prisma.aICreditTransaction.create({
                data: {
                  companyId,
                  userId: context.user!.id,
                  amount: creditsToAdd,
                  type: "PURCHASE",
                  status: "PENDING",
                  description: `Purchasing AI Credits (${creditsToAdd.toLocaleString()} Credits) - Awaiting Payment`,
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

              // 2. Resolve Platform Default M-Pesa Credentials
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

              if(checkoutRequestId) {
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

    return NextResponse.json({
                success: true,
                checkoutRequestId,
                referenceId: internalReference,
                amount: calculatedKes,
                credits: creditsToAdd,
                phone: normalizedPhone,
                message: `M-Pesa STK push of KES ${calculatedKes.toLocaleString()} sent to ${normalizedPhone}. Enter your PIN to complete credit purchase.`,
              });
    } catch (error: any) {
          console.error("[ADMIN_CREDIT_TOPUP_ERROR]", error);
          return NextResponse.json(
            { success: false, error: "Failed to initiate credit top-up" },
            { status: error?.statusCode || 500 }
          );
        }
      },
      { requireAuth: true, requireTenant: true, requireRateLimit: true }
    );

