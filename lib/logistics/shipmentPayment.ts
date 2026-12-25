/**
 * lib/logistics/shipmentPayment.ts
 *
 * Online payment for a shipment. Money goes to the account set up for the business. Starting a payment proves
 * nothing: a shipment is paid only by `syncAuthoritativePayment`, after the gateway has confirmed.
 */
import { randomBytes } from "crypto";
import prisma from "@/server/db/prismadb";
import { acquireLock, releaseLock } from "@/lib/lock/distributed-lock";
import { executeStkPush } from "@/lib/payments/mpesa";
import { initializePaystackTransaction, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { getAvailableStorePaymentMethods, resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { isFullyRefundedCharge, syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { loadSettings, loadShipment, ShipmentError } from "./shipments";

export type OnlineMethod = "MPESA" | "PAYSTACK";
/** How long an unanswered prompt stays on a phone. A second one in that time could charge twice. */
const PROMPT_MS = 90_000;

async function accountFor(companyId: string, method: OnlineMethod) {
  const config = await resolvePaymentConfiguration({ purpose: "ORDER", provider: method, storeId: companyId }).catch((err) => {
    console.error("[SHIPMENT_PAYMENT_SETUP]", companyId, err?.message);
    return null;
  });
  const keys = config?.credentials as any;
  const ready = method === "MPESA" ? keys?.consumerKey && keys?.shortcode && keys?.passkey : keys?.secretKey;
  return config && ready ? { keys, ownership: config.ownership, credentialSource: config.credentialSource } : null;
}

export async function onlineMethods(companyId: string): Promise<OnlineMethod[]> {
  const offered = await getAvailableStorePaymentMethods({ storeId: companyId }).catch(() => null);
  const wanted = (["MPESA", "PAYSTACK"] as const).filter((m) => offered?.availableMethods.some((x) => x.provider === m));
  const ready = await Promise.all(wanted.map(async (m) => ((await accountFor(companyId, m)) ? m : null)));
  return ready.filter((m): m is OnlineMethod => m !== null);
}

const PAYABLE = ["PENDING_PAYMENT", "CONFIRMED", "SCHEDULED", "DRIVER_ASSIGNED", "ASSIGNED", "DRIVER_EN_ROUTE_TO_PICKUP", "ARRIVED_AT_PICKUP", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "ARRIVED_AT_DESTINATION", "DELIVERED", "COMPLETED"];

export async function startShipmentPayment(input: { companyId: string; deliveryId: string; method: string; phone?: string | null; email?: string | null; returnUrl: string }) {
  const method = String(input.method || "").toUpperCase();
  const lock = await acquireLock(`shipment-pay:${input.deliveryId}`, 45);
  if (!lock) throw new ShipmentError("Your payment is already being processed. Please wait a moment.", 409);
  try {
    const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
    const order = d.CustomerOrders[0];
    const total = Number(d.totalAmount || 0);
    if (!order || total <= 0) throw new ShipmentError("This shipment has no price yet", 409);
    if (order.paymentStatus === "COMPLETED") throw new ShipmentError("This shipment is already paid", 409);
    if (!PAYABLE.includes(d.status)) throw new ShipmentError("This shipment cannot be paid right now", 409);
    const settings = await loadSettings(d.companyId);

    if (method === "CASH_ON_DELIVERY") {
      if (!settings.acceptPayOnDelivery) throw new ShipmentError("This business takes payment before delivery");
      await prisma.customerOrder.update({ where: { id: order.id }, data: { paymentOption: "CASH_ON_DELIVERY" } });
      if (d.status === "PENDING_PAYMENT") {
        const { transitionDeliveryStatus } = await import("@/lib/delivery-lifecycle");
        await transitionDeliveryStatus({ deliveryId: d.id, nextStatus: "CONFIRMED", actorName: d.customerName || "Customer", note: "The customer chose to pay on delivery" });
      }
      return { method: "CASH_ON_DELIVERY" as const, status: "CONFIRMED", message: "Booking confirmed. Pay when your shipment is delivered." };
    }
    if (method !== "MPESA" && method !== "PAYSTACK") throw new ShipmentError("Choose how you want to pay");
    if (!settings.acceptOnlinePayment) throw new ShipmentError("This business takes payment on delivery");
    const account = await accountFor(d.companyId, method);
    if (!account) throw new ShipmentError(`This business does not take ${method === "MPESA" ? "M-Pesa" : "card payments"} online yet. Choose another way to pay.`, 409);
    const currency = d.company.currency || "KES";

    if (method === "MPESA") {
      if (currency !== "KES") throw new ShipmentError("M-Pesa takes Kenya shillings only");
      const phone = normalizePhoneNumber(input.phone || d.customerContact || "");
      if (!/^254\d{9}$/.test(phone)) throw new ShipmentError("Enter a valid M-Pesa phone number, for example 0712 345 678");
      if (order.transactionReference) {
        const open = await prisma.mpesaPrompt.findFirst({ where: { checkoutRequestId: order.transactionReference, settledAt: null, createdAt: { gte: new Date(Date.now() - PROMPT_MS) } }, select: { id: true } });
        if (open) return { method: "MPESA" as const, message: "Check your phone and enter your M-Pesa PIN." };
      }
      const prompt = await executeStkPush({
        phoneNumber: phone, amount: Math.ceil(total), accountReference: d.trackingNumber.replace(/[^A-Z0-9]/gi, "").slice(-12), transactionDesc: "Delivery payment",
        // The order keeps the request id, which is how Safaricom's answer finds it.
        orderId: order.id, credentials: account.keys,
      }).catch((err: any) => {
        console.error("[SHIPMENT_MPESA_PROMPT]", d.companyId, err?.message);
        return null;
      });
      if (!prompt?.CheckoutRequestID || prompt.ResponseCode !== "0") throw new ShipmentError("M-Pesa did not accept the request. Please try again in a moment.", 502);
      await prisma.customerOrder.update({ where: { id: order.id }, data: { paymentOption: "MPESA", mpesaPhone: phone } });
      return { method: "MPESA" as const, checkoutRequestId: prompt.CheckoutRequestID as string, message: "Check your phone and enter your M-Pesa PIN." };
    }

    const email = String(input.email || d.customerEmail || order.email || "").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new ShipmentError("Enter an email address for your card receipt");
    // A gateway refuses a reference it has seen, so each attempt has its own. Saved first, so its notice finds the order.
    const reference = `${d.trackingNumber}-${randomBytes(3).toString("hex").toUpperCase()}`;
    await prisma.customerOrder.update({ where: { id: order.id }, data: { paymentOption: "PAYSTACK", transactionReference: reference } });
    const started = await initializePaystackTransaction({
      email, amount: total, currency, reference, credentials: account.keys,
      callbackUrl: `${input.returnUrl}${input.returnUrl.includes("?") ? "&" : "?"}reference=${encodeURIComponent(reference)}`,
      metadata: { purpose: "ORDER", orderId: order.id, companyId: d.companyId, trackingNumber: d.trackingNumber, ownership: account.ownership, credentialSource: account.credentialSource },
    }).catch((err: any) => {
      console.error("[SHIPMENT_CARD_START]", d.companyId, err?.message);
      return null;
    });
    if (!started?.authorization_url) throw new ShipmentError("The card payment page could not be opened. Please try again in a moment.", 502);
    return { method: "PAYSTACK" as const, reference, authorizationUrl: started.authorization_url as string };
  } finally {
    await releaseLock(lock);
  }
}

/** Asks the gateway about a card payment and settles it. Returns whether the shipment is paid. */
export async function checkCardPayment(reference: string): Promise<{ paid: boolean; companyId: string; trackingNumber: string } | null> {
  const order = await prisma.customerOrder.findFirst({
    where: { transactionReference: reference, deliveryId: { not: null } },
    include: { Delivery: { select: { companyId: true, trackingNumber: true } } },
  });
  if (!order?.Delivery) return null;
  const at = { companyId: order.Delivery.companyId, trackingNumber: order.Delivery.trackingNumber };
  if (order.paymentStatus === "COMPLETED") return { paid: true, ...at };
  const account = await accountFor(at.companyId, "PAYSTACK");
  if (!account) return { paid: false, ...at };
  const charge = await verifyPaystackTransaction(encodeURIComponent(reference), account.keys).catch(() => null);
  if (charge?.status !== "success" || charge.reference !== reference) return { paid: false, ...at };
  const transactionId = String(charge.id);
  const amount = Number(charge.amount || 0) / 100;
  if (await isFullyRefundedCharge(order, { transactionId, reference })) return { paid: false, ...at };
  if (amount + 0.01 < Number(order.totalFinalPrice || 0)) {
    console.error(`[SHIPMENT_CARD_CHECK] ${reference}: ${amount} received for ${order.totalFinalPrice}`);
    return { paid: false, ...at };
  }
  await syncAuthoritativePayment({
    orderId: order.id, transactionId, providerTransactionId: transactionId, internalReference: reference, amount, feeAmount: Number(charge.fees || 0) / 100,
    currency: charge.currency || "KES", provider: "PAYSTACK", channel: "WEBSITE", status: "COMPLETED", companyId: at.companyId,
    metadata: { ownership: account.ownership, credentialSource: account.credentialSource, reference }, paidAt: charge.paid_at ? new Date(charge.paid_at) : new Date(),
  });
  return { paid: true, ...at };
}

/** Asks Safaricom again about an open prompt, for a customer who is waiting on the page. */
export async function checkMpesaPayment(order: { id: string; transactionReference?: string | null }): Promise<boolean> {
  if (order.transactionReference) {
    const { processMpesaCallback } = await import("@/lib/whatsapp/payments/mpesaCallbackHandler");
    await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: order.transactionReference } } }, { attempts: 1 }).catch((err) => console.warn("[SHIPMENT_MPESA_CHECK]", err?.message));
  }
  const now = await prisma.customerOrder.findUnique({ where: { id: order.id }, select: { paymentStatus: true } });
  return now?.paymentStatus === "COMPLETED";
}
