/**
 * app/api/subscriptions/mpesa/callback/route.ts
 *
 * Dedicated Safaricom Daraja STK Push Callback Webhook for SalesmanPro SaaS Subscriptions.
 * Treats the message as a hint, confirms the payment with Safaricom, activates tenant subscriptions in real-time,
 * updates payment ledger records, revalidates store cache, and triggers an automated WhatsApp receipt.
 */

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { sendWhatsApp } from "@/lib/whatsapp";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { settleMpesaPayment } from "@/lib/subscriptions/settleMpesaPayment";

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

    console.log("[SUBSCRIPTION_MPESA_CALLBACK_RECEIVED]", JSON.stringify(body));

    const stk = body?.Body?.stkCallback;
    if (!stk) {
      return new NextResponse(
        JSON.stringify({ ResultCode: 1, ResultDesc: "Missing stkCallback body" }),
        { status: 400, headers: { "Content-Type": "application/json", ...CORS_HEADERS } }
      );
    }

    const { CheckoutRequestID, MerchantRequestID } = stk;

    const metaItems: Array<{ Name: string; Value?: string | number }> =
      stk.CallbackMetadata?.Item || [];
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

      // The message is a hint. Safaricom's own answer decides.
      const outcome = await settleMpesaPayment(matchingPayment.id, {
        receipt: mpesaReceipt === CheckoutRequestID ? undefined : mpesaReceipt,
        attempts: 3,
      });

      if (outcome === "PAID") {
        const settled = await prisma.subscriptionCompany.findUniqueOrThrow({
          where: { id: sub.id },
          select: { renewalDate: true, plan: { select: { name: true } } },
        });

        // Send Instant WhatsApp Payment Receipt to customer
        const recipientPhone =
          normalizedPhone ||
          normalizePhoneNumber(sub.user?.phone || "");

        if (recipientPhone) {
          try {
            const storeName = sub.company?.name || "Merchant";
            const planName = settled.plan?.name || "SaaS Plan";
            const formattedRenewal = (settled.renewalDate || new Date()).toLocaleDateString("en-KE", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });

            const confirmationMessage =
              `✅ *Payment Confirmed — ${storeName}*\n\n` +
              `Your Safaricom M-Pesa payment for *${planName}* has been received!\n\n` +
              `💳 *Receipt*: ${mpesaReceipt}\n` +
              `💰 *Amount*: KES ${matchingPayment.amount}\n` +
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
        console.log(`[SUBSCRIPTION_MPESA_${outcome}] Sub: ${sub.id}`);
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

