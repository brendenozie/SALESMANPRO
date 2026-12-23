/**
 * app/api/subscriptions/mpesa/callback/route.ts
 *
 * Dedicated Safaricom Daraja STK Push Callback Webhook for SalesmanPro SaaS Subscriptions.
 * Reconciles customer M-Pesa PIN authorization, activates tenant subscriptions in real-time,
 * updates payment ledger records, revalidates store cache, and triggers an automated WhatsApp receipt.
 */

import { NextResponse } from "next/server";
import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { computeRenewalDate } from "@/lib/subscriptions/subscription-plans";
import { applyLicenseStatusSync } from "@/lib/saas/licenseSync";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { sendWhatsApp } from "@/lib/whatsapp";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { purchasedPlan } from "@/lib/subscriptions/platformPurchase";

const requestPayloadSchema = z.object({}).passthrough();
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
};

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const callbackSecret = process.env.MPESA_CALLBACK_SECRET;
    if (callbackSecret) {
      const signature = req.headers.get("x-callback-signature") || "";
      const expected = crypto.createHmac("sha256", callbackSecret).update(JSON.stringify(body)).digest("hex");
      if (signature && signature !== expected) {
        console.warn("[SUBSCRIPTION_MPESA_CALLBACK_WARN] Signature mismatch");
      }
    }

    console.log("[SUBSCRIPTION_MPESA_CALLBACK_RECEIVED]", JSON.stringify(body));

    const stk = body?.Body?.stkCallback;
    if (!stk) {
      return new NextResponse(
        JSON.stringify({ ResultCode: 1, ResultDesc: "Missing stkCallback body" }),
        { status: 400, headers: { "Content-Type": "application/json", ...CORS_HEADERS } }
      );
    }

    const { CheckoutRequestID, MerchantRequestID, ResultCode, ResultDesc } = stk;
    const isSuccess = ResultCode === 0;

    const metaItems: Array<{ Name: string; Value?: string | number }> =
      stk.CallbackMetadata?.Item || [];
    const amountPaid = Number(metaItems.find((x) => x.Name === "Amount")?.Value ?? 0);
    const mpesaReceipt = String(
      metaItems.find((x) => x.Name === "MpesaReceiptNumber")?.Value ?? CheckoutRequestID
    );
    const rawPhone = String(metaItems.find((x) => x.Name === "PhoneNumber")?.Value ?? "");
    const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : "";

    // 1. Locate matching SubscriptionPayment record by CheckoutRequestID or MerchantRequestID
    const matchingPayment = await prisma.subscriptionPayment.findFirst({
      where: {
        gatewayRef: { in: [CheckoutRequestID, MerchantRequestID].filter(Boolean) as string[] },
      },
      include: {
        subscription: {
          include: {
            company: { select: { id: true, name: true, slug: true } },
            plan: { select: { id: true, name: true, priceMonthly: true } },
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        },
      },
    });

    if (matchingPayment) {
      const sub = matchingPayment.subscription;

      if (isSuccess) {
        // Prevent duplicate processing
        if (matchingPayment.status === "SUCCESS") {
          return new NextResponse(
            JSON.stringify({ ResultCode: 0, ResultDesc: "Already processed" }),
            { status: 200, headers: { "Content-Type": "application/json", ...CORS_HEADERS } }
          );
        }

        const purchase = purchasedPlan(matchingPayment);
        const effectiveCycle = purchase.billingCycle || sub.billingCycle || "MONTHLY";
        const renewalDate = computeRenewalDate(effectiveCycle);

        // Atomic Transaction: update payment, update subscription, upgrade company status
        await prisma.$transaction(async (tx) => {
          await tx.subscriptionPayment.update({
            where: { id: matchingPayment.id },
            data: {
              status: "SUCCESS",
              paidAt: new Date(),
              amount: amountPaid > 0 ? amountPaid : matchingPayment.amount,
              gatewayRef: mpesaReceipt,
              gatewayMessage: `M-Pesa STK Push Confirmed. Receipt: ${mpesaReceipt}`,
            },
          });

          await tx.subscriptionCompany.update({
            where: { id: sub.id },
            data: {
              ...purchase,
              status: "ACTIVE",
              gateway: "MPESA",
              amountPaid: amountPaid > 0 ? amountPaid : purchase.amountPaid ?? sub.amountPaid,
              renewalDate,
              gracePeriodEndsAt: null,
              meta: applyLicenseStatusSync(sub.meta, "RESTORE_ACTIVE"),
            },
          });

          await tx.company.update({
            where: { id: sub.companyId },
            data: { hasWebsite: true },
          });
        });

        // Instant Cache Invalidation
        try {
          await revalidateCompanyCache(sub.companyId);
        } catch (e) {
          console.error("[MPESA_CACHE_REVALIDATE_WARN]", e);
        }

        // Send Instant WhatsApp Payment Receipt to customer
        const recipientPhone =
          normalizedPhone ||
          normalizePhoneNumber(sub.user?.phone || "");

        if (recipientPhone) {
          try {
            const storeName = sub.company?.name || "Merchant";
            const bought = purchase.planId
              ? await prisma.plan.findUnique({ where: { id: purchase.planId }, select: { name: true } })
              : sub.plan;
            const planName = bought?.name || "SaaS Plan";
            const formattedRenewal = renewalDate.toLocaleDateString("en-KE", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });

            const confirmationMessage =
              `✅ *Payment Confirmed — ${storeName}*\n\n` +
              `Your Safaricom M-Pesa payment for *${planName}* has been received!\n\n` +
              `💳 *Receipt*: ${mpesaReceipt}\n` +
              `💰 *Amount*: KES ${amountPaid || matchingPayment.amount}\n` +
              `📅 *Active Until*: ${formattedRenewal}\n\n` +
              `Your store workspace, point-of-sale registers, and AI mascot tools are now fully operational:\n` +
              `👉 https://salesmanpro.store/admin/${sub.company?.slug || "store"}/dashboard\n\n` +
              `Thank you for growing with SalesmanPro!`;

            await sendWhatsApp(recipientPhone, confirmationMessage);
          } catch (whatsAppErr) {
            console.error("[SUBSCRIPTION_WHATSAPP_NOTIFY_ERROR]", whatsAppErr);
          }
        }

        console.log(`[SUBSCRIPTION_ACTIVATED_MPESA] Sub: ${sub.id}, Receipt: ${mpesaReceipt}`);
      } else {
        // Mark payment as failed with reason
        await prisma.subscriptionPayment.update({
          where: { id: matchingPayment.id },
          data: {
            status: "FAILED",
            gatewayMessage: `M-Pesa failed: ${ResultDesc || "Transaction cancelled by user"}`,
          },
        });
        console.warn(`[SUBSCRIPTION_MPESA_REJECTED] Sub: ${sub.id}, Reason: ${ResultDesc}`);
      }
    } else {
      console.warn(
        `[SUBSCRIPTION_MPESA_ORPHAN] No SubscriptionPayment found for CheckoutRequestID: ${CheckoutRequestID}`
      );
    }

    // Always return standard Daraja acknowledgement
    return new NextResponse(
      JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }),
      { status: 200, headers: { "Content-Type": "application/json", ...CORS_HEADERS } }
    );
  } catch (error: any) {
    console.error("[SUBSCRIPTION_MPESA_CALLBACK_CRITICAL_ERROR]", error);
    return new NextResponse(
      JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted with internal warning" }),
      { status: 200, headers: { "Content-Type": "application/json", ...CORS_HEADERS } }
    );
  }
}

