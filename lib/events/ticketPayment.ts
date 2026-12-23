/**
 * lib/events/ticketPayment.ts
 *
 * Starts and confirms ticket payments with the same gateways and credentials as store orders
 * (`lib/payments/resolver.ts`). Webhooks settle most orders; `confirmTicketPayment` asks the gateway
 * directly when the buyer comes back, because a store's own Stripe or PayPal account does not report
 * to our webhooks and PayPal only takes the money once we capture it.
 */
import prisma from "@/server/db/prismadb";
import type { PaymentSettings } from "@prisma/client";
import { cacheGet, cacheSet } from "@/lib/cache";
import { resolvePaymentConfiguration, type PaymentProvider } from "@/lib/payments/resolver";
import { initiateMpesaPayment } from "@/lib/payments/mpesa";
import { initiatePaystackPayment, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { initiateStripePaymentIntent } from "@/lib/paymentsv2/stripe";
import { createPaypalOrder, getPaypalAccessToken } from "@/lib/paymentsv2/paypal";
import { timeoutMs } from "@/lib/paymentsv2/utils";
import { reconcileEventTicketPayment } from "@/lib/events/paymentReconciliation";
import { getEnabledPaymentMethods, type PublicPaymentMethod } from "@/utils/payment-utils";

const PROVIDERS: Record<string, PaymentProvider> = {
  mpesa: "MPESA",
  paystack: "PAYSTACK",
  ghuba: "PAYSTACK",
  stripe: "STRIPE",
  paypal: "PAYPAL",
};

/** What a store's customers can pay tickets with. A store without its own gateway uses the platform's. */
export function ticketPaymentMethods(settings: PaymentSettings | null | undefined): PublicPaymentMethod[] {
  const enabled = getEnabledPaymentMethods(settings ?? null);
  return enabled.length > 0 ? enabled : [{ id: "ghuba", label: "Card or M-Pesa", isEnabled: true, meta: {} }];
}

export interface TicketPaymentOrder {
  id: string;
  checkoutReference: string;
  companyId: string;
  total: number;
  currency: string;
  email: string;
  phone?: string | null;
  returnUrl?: string;
}

export interface StartedPayment {
  gatewayReference: string;
  authorizationUrl: string | null;
  collectedBy: "PLATFORM" | "STORE";
  message: string;
}

export async function startTicketPayment(method: string, order: TicketPaymentOrder): Promise<StartedPayment> {
  const provider = PROVIDERS[method];
  if (!provider) throw new Error(`Unsupported payment method: ${method}`);
  const resolved = await resolvePaymentConfiguration({ purpose: "ORDER", provider, storeId: order.companyId });
  const collectedBy = resolved.ownership === "MERCHANT_MANAGED" ? "STORE" : "PLATFORM";
  const forGateway = {
    id: order.id,
    companyId: order.companyId,
    trackingNumber: order.checkoutReference,
    currency: order.currency,
    totalPrice: order.total,
    totalFinalPrice: order.total,
    returnUrl: order.returnUrl,
  };

  // The resolver may answer with another provider when the store's own is not usable.
  switch (resolved.provider) {
    case "MPESA": {
      if (!order.phone) throw new Error("An M-Pesa phone number is required.");
      const res: any = await initiateMpesaPayment(forGateway, order.phone, resolved.credentials as any);
      const id = res?.CheckoutRequestID;
      if (!id) throw new Error("M-Pesa did not accept the request.");
      return { gatewayReference: String(id), authorizationUrl: null, collectedBy, message: "Check your phone and enter your M-Pesa PIN." };
    }
    case "PAYSTACK": {
      const res = await initiatePaystackPayment(forGateway, order.email, resolved.credentials as any, order.returnUrl);
      return { gatewayReference: res.reference, authorizationUrl: res.authorization_url, collectedBy, message: "Continue to the payment page." };
    }
    case "STRIPE": {
      const res = await initiateStripePaymentIntent(forGateway, resolved.credentials as any);
      if (!res?.url) throw new Error("The card payment page could not be opened.");
      return { gatewayReference: String(res.id), authorizationUrl: res.url, collectedBy, message: "Continue to the payment page." };
    }
    case "PAYPAL": {
      const res = await createPaypalOrder(forGateway, resolved.credentials as any);
      const url = res?.links?.find((l: any) => l.rel === "approve")?.href;
      if (!url) throw new Error("PayPal did not return a payment page.");
      return { gatewayReference: String(res.id), authorizationUrl: url, collectedBy, message: "Continue to PayPal." };
    }
    default:
      throw new Error(`Unsupported payment method: ${method}`);
  }
}

/** Asks the gateway about an order that is not paid yet. Changes nothing unless the gateway says it is paid. */
export async function confirmTicketPayment(checkoutReference: string): Promise<void> {
  const order = await prisma.eventTicketPurchase.findFirst({
    where: { checkoutReference, paymentStatus: { in: ["PENDING", "CANCELLED", "FAILED"] }, transactionId: { not: null } },
    select: { transactionId: true, paymentMethod: true, statusReason: true, needsAttention: true, createdAt: true, event: { select: { companyId: true } } },
  });
  const reference = order?.transactionId;
  const companyId = order?.event.companyId;
  const provider = PROVIDERS[order?.paymentMethod || ""];
  if (!order || !reference || !companyId || !provider || order.needsAttention) return;
  if (order.statusReason === "STAFF" || order.statusReason === "NOT_STARTED") return;
  if (Date.now() - order.createdAt.getTime() > 48 * 3600_000) return;

  // The buyer's page asks every few seconds. The gateway does not need to hear from us that often.
  const recently = `ticket-payment-check:${checkoutReference}`;
  if (await cacheGet(recently).catch(() => null)) return;
  await cacheSet(recently, 1, 8).catch(() => undefined);

  if (provider === "MPESA") {
    const { processMpesaCallback } = await import("@/lib/whatsapp/payments/mpesaCallbackHandler");
    await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: reference } } }, { attempts: 1 });
    return;
  }

  const resolved = await resolvePaymentConfiguration({ purpose: "ORDER", provider, storeId: companyId });
  // Confirmed by the store's own account, it cannot settle an order the platform collected.
  const ownAccount = resolved.ownership === "MERCHANT_MANAGED" ? companyId : null;
  const settle = (transactionId: string, paidAmount: number) =>
    reconcileEventTicketPayment({ references: [checkoutReference], transactionId, status: "PAID", paidAmount, companyId: ownAccount });

  if (resolved.provider === "PAYSTACK") {
    const payment = await verifyPaystackTransaction(reference, resolved.credentials as any);
    if (payment?.status === "success") await settle(String(payment.id || reference), Number(payment.amount) / 100);
  } else if (resolved.provider === "STRIPE" && reference.startsWith("cs_")) {
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${(resolved.credentials as any).secretKey}` },
      signal: AbortSignal.timeout(timeoutMs()),
    });
    const session = await res.json();
    if (res.ok && session.payment_status === "paid") {
      await settle(String(session.payment_intent || session.id), Number(session.amount_total || 0) / 100);
    }
  } else if (resolved.provider === "PAYPAL") {
    const { clientId, clientSecret, baseUrl } = resolved.credentials as any;
    const headers = { Authorization: `Bearer ${await getPaypalAccessToken(clientId, clientSecret, baseUrl)}`, "Content-Type": "application/json" };
    const orderUrl = `${baseUrl}/v2/checkout/orders/${encodeURIComponent(reference)}`;
    let paypal = await (await fetch(orderUrl, { headers, signal: AbortSignal.timeout(timeoutMs()) })).json();
    if (paypal?.status === "APPROVED") {
      paypal = await (
        await fetch(`${orderUrl}/capture`, {
          method: "POST",
          headers: { ...headers, "PayPal-Request-Id": `capture-${reference}` },
          signal: AbortSignal.timeout(timeoutMs()),
        })
      ).json();
    }
    const capture = paypal?.purchase_units?.[0]?.payments?.captures?.[0];
    if (paypal?.status === "COMPLETED" && capture?.status === "COMPLETED") await settle(String(capture.id), Number(capture.amount?.value || 0));
  }
}
