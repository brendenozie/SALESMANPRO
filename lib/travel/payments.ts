/**
 * lib/travel/payments.ts
 *
 * Money for travel bookings. Starting a payment proves nothing: a booking is paid only by
 * `settleTravelPayment`, after the gateway has confirmed, or by staff recording what they received.
 * Every attempt and refund stays on the booking (`payments`), and each is counted once.
 */
import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { creditTicketSale, deductTicketRefund, reportUncredited } from "@/lib/events/ticketSettlement";
import { acquireLock, releaseLock } from "@/lib/lock/distributed-lock";
import { getOrCreateStoreSettlementBalance, recordPaymentException } from "@/lib/payments/ledgerService";
import { initiateStkPush } from "@/lib/payments/mpesa";
import { initializePaystackTransaction, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { getAvailableStorePaymentMethods, resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { entriesOf, money, moneyOf, referenceOf, refundToSettle, type PaymentEntry } from "./bookingRules";
import {
  announceBookingChange, applyBookingChange, historyEntry, HOLD_EXPIRED, inTransaction, SYSTEM, TravelError, TRAVEL_WHERE, type Actor,
} from "./bookings";
import { notifyTravelTeam, queueTravelUpdate, sendSoon } from "./travelNotifications";

type Tx = Prisma.TransactionClient;
/** How long an unanswered M-Pesa prompt stays on a phone. A second one in that time could charge twice. */
const PROMPT_MS = 90_000;
const KIND = "TRAVEL";

type Payable = { id: string; status: string; holdExpiresAt?: Date | null; totalPrice?: number | null; amountPaid?: number | null; refundAmount?: number | null; depositAmount?: number | null };

/** What the customer may pay now. A request must be confirmed by the store first. */
export function payableNow(b: Payable): { deposit: number | null; balance: number } | null {
  const { balanceDue, amountPaid } = moneyOf(b);
  const awaiting = b.status === "PENDING" && Boolean(b.holdExpiresAt && b.holdExpiresAt > new Date());
  if (balanceDue <= 0 || (b.status !== "CONFIRMED" && !awaiting)) return null;
  const deposit = money(b.depositAmount || 0);
  return { balance: balanceDue, deposit: amountPaid === 0 && deposit > 0 && deposit < balanceDue ? deposit : null };
}

/** Which ways of paying online the store has set up. */
export async function onlineMethods(companyId: string) {
  const { availableMethods } = await getAvailableStorePaymentMethods({ storeId: companyId }).catch(() => ({ availableMethods: [] }));
  const has = (provider: string) => availableMethods.some((m) => m.provider === provider);
  return { card: has("PAYSTACK"), mpesa: has("MPESA") };
}

export async function startTravelPayment(input: { companyId: string; bookingId: string; method: "PAYSTACK" | "MPESA"; option: "DEPOSIT" | "BALANCE"; phone?: string | null; returnUrl: string }) {
  const lock = await acquireLock(`travel-pay:${input.bookingId}`, 45);
  if (!lock) throw new TravelError("Your payment is already being processed. Please wait a moment.", 409);
  try {
    const booking = await prisma.booking.findFirst({ where: { id: input.bookingId, companyId: input.companyId, ...TRAVEL_WHERE } });
    if (!booking) throw new TravelError("Booking not found.", 404);
    const payable = payableNow(booking);
    if (!payable) throw new TravelError("There is nothing to pay on this booking right now.", 409);
    const amount = input.option === "DEPOSIT" && payable.deposit ? payable.deposit : payable.balance;
    const currency = booking.currency || "KES";
    const waiting = entriesOf(booking).find((p) => p.method === "MPESA" && p.status === "PENDING" && Date.now() - new Date(p.at).getTime() < PROMPT_MS);
    if (waiting) return { method: "MPESA" as const, reference: waiting.ref, amount: waiting.amount, currency, message: "Check your phone and enter your M-Pesa PIN." };

    const config = await resolvePaymentConfiguration({ purpose: "ORDER", provider: input.method, storeId: input.companyId }).catch((err) => {
      console.error("[TRAVEL_PAYMENT_SETUP]", input.companyId, err?.message);
      return null;
    });
    const keys = config?.credentials as any;
    if (!config || !(input.method === "MPESA" ? keys?.consumerKey && keys?.shortcode : keys?.secretKey)) {
      throw new TravelError(`This business does not take ${input.method === "MPESA" ? "M-Pesa" : "card payments"} online yet. Choose another way to pay, or contact them.`);
    }
    const collectedBy: PaymentEntry["collectedBy"] = config.credentialSource === "PLATFORM_DEFAULT" ? "PLATFORM" : "STORE";
    const save = (ref: string, charged: number) =>
      inTransaction(async (tx) => {
        const latest = await tx.booking.findUniqueOrThrow({ where: { id: booking.id }, select: { payments: true } });
        const entry: PaymentEntry = { type: "PAYMENT", ref, method: input.method, amount: charged, status: "PENDING", collectedBy, at: new Date().toISOString() };
        await tx.booking.update({
          where: { id: booking.id },
          data: { payments: [...entriesOf(latest), entry] as any, paymentRefs: { push: ref }, paymentMethod: input.method, paymentReference: ref },
        });
      });

    if (input.method === "MPESA") {
      if (currency !== "KES") throw new TravelError(`M-Pesa takes Kenya shillings only, and this trip is priced in ${currency}.`);
      const phone = normalizePhoneNumber(input.phone || booking.contactPhone || "");
      if (!/^254\d{9}$/.test(phone || "")) throw new TravelError("Enter a valid M-Pesa phone number, for example 0712 345 678.");
      const charged = Math.max(1, Math.ceil(amount));
      const prompt = await initiateStkPush({
        phoneNumber: phone!, amount: charged, accountReference: referenceOf(booking).replace(/[^A-Z0-9]/gi, "").slice(-12), transactionDesc: "Trip booking", credentials: keys,
      }).catch((err: any) => {
        console.error("[TRAVEL_MPESA_PROMPT]", input.companyId, err?.message);
        return null;
      });
      if (!prompt?.CheckoutRequestID || prompt.ResponseCode !== "0") throw new TravelError("M-Pesa did not accept the request. Please try again in a moment.", 502);
      await save(prompt.CheckoutRequestID, charged);
      return { method: "MPESA" as const, reference: prompt.CheckoutRequestID as string, amount: charged, currency, message: "Check your phone and enter your M-Pesa PIN." };
    }

    if (!booking.contactEmail) throw new TravelError("An email address is needed to pay by card. Please contact the business.");
    const reference = `${referenceOf(booking)}-${randomBytes(3).toString("hex").toUpperCase()}`;
    // Saved first, so the gateway's notice always finds its booking.
    await save(reference, amount);
    const started = await initializePaystackTransaction({
      email: booking.contactEmail, amount, currency, reference, callbackUrl: input.returnUrl, credentials: keys,
      metadata: { purpose: "TRAVEL_BOOKING", bookingId: booking.id, companyId: input.companyId },
    }).catch((err: any) => {
      console.error("[TRAVEL_CARD_START]", input.companyId, err?.message);
      return null;
    });
    if (!started?.authorization_url) {
      await settleTravelPayment({ reference, paid: false, reason: "The card page could not be opened" });
      throw new TravelError("The card payment page could not be opened. Please try again in a moment.", 502);
    }
    return { method: "PAYSTACK" as const, reference, amount, currency, authorizationUrl: started.authorization_url as string };
  } finally {
    await releaseLock(lock);
  }
}

const findByReference = (tx: Tx | typeof prisma, reference: string, companyId?: string | null) =>
  tx.booking.findFirst({
    where: {
      ...TRAVEL_WHERE,
      ...(companyId ? { companyId } : {}),
      // Bookings made before every attempt was recorded carry the reference in one of these.
      OR: [{ paymentRefs: { has: reference } }, { paymentReference: reference }, { bookingRef: reference }],
    },
  });

const paidBefore = (booking: { auditLog?: unknown }, reference: string) =>
  Array.isArray(booking.auditLog) &&
  (booking.auditLog as any[]).some((e) => e?.action === "PAYMENT_VERIFIED" && (e.reference === reference || String(e.note || "").includes(`Ref: ${reference}`)));

export interface Settlement {
  reference: string;
  paid: boolean;
  amount?: number;
  currency?: string;
  receipt?: string;
  reason?: string;
  /** Set when a store's own key signed the notice. It can only settle money that store collected. */
  signedByStore?: string | null;
}

/** Applies a gateway's final answer once. Safe to repeat. */
export async function settleTravelPayment(answer: Settlement): Promise<{ matched: boolean; repeated?: boolean; refused?: boolean; bookingId?: string }> {
  const { reference } = answer;
  if (!reference) return { matched: false };
  const found = await findByReference(prisma, reference, answer.signedByStore);
  if (!found) return { matched: false };
  const entry = entriesOf(found).find((p) => p.type === "PAYMENT" && p.ref === reference);
  if (answer.signedByStore && entry && entry.collectedBy !== "STORE") return { matched: true, refused: true, bookingId: found.id };
  const currency = found.currency || "KES";
  if (answer.paid && answer.currency && answer.currency.toUpperCase() !== currency.toUpperCase()) {
    await recordPaymentException({
      provider: KIND, reference, amount: answer.amount || 0, currency: answer.currency, exceptionType: "CURRENCY_MISMATCH",
      description: `Travel booking ${referenceOf(found)} is priced in ${currency}, but ${answer.currency} was paid.`,
    });
    return { matched: true, refused: true, bookingId: found.id };
  }

  const collectedBy = entry?.collectedBy || (answer.signedByStore ? "STORE" : "PLATFORM");
  const amount = money(answer.amount ?? entry?.amount ?? 0);
  const sale = { companyId: found.companyId, reference, currency, gross: amount, eventTitle: found.title || "Trip", kind: KIND, description: `Travel booking ${referenceOf(found)}: ${found.title}` };
  let credit = answer.paid && collectedBy === "PLATFORM" && amount > 0;
  if (credit) {
    // Opened outside the transaction, because a first balance counts the store's earlier sales.
    const balance = await getOrCreateStoreSettlementBalance(found.companyId);
    if (balance.currency !== currency) credit = false;
  }

  const outcome = await inTransaction(async (tx) => {
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: found.id } });
    const entries = entriesOf(booking);
    const at = entries.findIndex((p) => p.type === "PAYMENT" && p.ref === reference);
    if (entries[at]?.status === "PAID" || paidBefore(booking, reference)) return null;
    const settled: PaymentEntry = {
      ...(at >= 0 ? entries[at] : { type: "PAYMENT", ref: reference, method: booking.paymentMethod || "ONLINE", at: new Date().toISOString() }),
      collectedBy, amount: answer.paid ? amount : entries[at]?.amount ?? amount,
      status: answer.paid ? "PAID" : "FAILED",
      ...(answer.receipt ? { receipt: answer.receipt } : {}),
      ...(answer.reason ? { reason: answer.reason } : {}),
      settledAt: new Date().toISOString(),
    } as PaymentEntry;
    const payments = at >= 0 ? entries.map((p, i) => (i === at ? settled : p)) : [...entries, settled];
    if (!answer.paid) {
      await tx.booking.update({ where: { id: booking.id }, data: { payments: payments as any } });
      return null;
    }
    const amountPaid = money((booking.amountPaid || 0) + amount);
    if (credit) await creditTicketSale(tx, sale);
    let current = await tx.booking.update({
      where: { id: booking.id },
      data: {
        payments: payments as any,
        ...(at < 0 ? { paymentRefs: { push: reference } } : {}),
        ...moneyOf({ ...booking, amountPaid }),
        holdExpiresAt: null,
        auditLog: [...(Array.isArray(booking.auditLog) ? (booking.auditLog as any[]) : []), historyEntry(SYSTEM, "PAYMENT_VERIFIED", { reference, note: `${currency} ${amount.toLocaleString("en-US")}${answer.receipt ? `, receipt ${answer.receipt}` : ""}` })],
      },
    });
    let change: Awaited<ReturnType<typeof applyBookingChange>> | null = null;
    let stuck = false;
    // Money that arrives after the hold ran out takes the seats again when it can.
    const late = booking.status === "CANCELLED" && booking.cancellationReason === HOLD_EXPIRED;
    if (booking.status === "PENDING" || late) {
      try {
        change = await applyBookingChange(tx, booking.companyId, booking.id, { status: "CONFIRMED" }, SYSTEM);
        current = change.after;
      } catch (err) {
        if (!(err instanceof TravelError)) throw err;
        stuck = true;
      }
    } else if (booking.status === "CANCELLED") stuck = true;
    if (!change) {
      current = await tx.booking.update({ where: { id: booking.id }, data: queueTravelUpdate(current, stuck ? "PAID_NEEDS_HELP" : "PAYMENT_RECEIVED") });
    }
    return { booking: current, stuck };
  });
  if (!outcome) return { matched: true, repeated: answer.paid, bookingId: found.id };
  if (answer.paid && collectedBy === "PLATFORM" && !credit && amount > 0) await reportUncredited(sale);

  const { booking, stuck } = outcome;
  sendSoon(booking.id);
  void notifyTravelTeam({
    companyId: booking.companyId, bookingId: booking.id, userIds: [booking.assignedToId],
    eventType: "PAYMENT_COMPLETED", severity: stuck ? "CRITICAL" : "INFO",
    title: stuck ? `Paid, but not booked: ${booking.title}` : `Paid: ${booking.title}`,
    message: `${booking.contactName || "A customer"} paid ${currency} ${amount.toLocaleString("en-US")} for ${referenceOf(booking)}. ${
      stuck ? "The booking is cancelled and could not be restored. Find another date or refund them." : booking.balanceDue ? `${currency} ${booking.balanceDue.toLocaleString("en-US")} is still due.` : "It is paid in full."
    }`,
    key: `travel-paid-${booking.id}-${reference}`,
  });
  return { matched: true, bookingId: booking.id };
}

/** Asks Paystack about a payment when the customer comes back, in case its notice is late. */
export async function checkCardPayment(companyId: string, reference: string) {
  const booking = await findByReference(prisma, reference, companyId);
  if (!booking) throw new TravelError("Booking not found.", 404);
  const entry = entriesOf(booking).find((p) => p.ref === reference);
  if (entry?.status === "PAID" || paidBefore(booking, reference)) return booking.id;
  const config = await resolvePaymentConfiguration({ purpose: "ORDER", provider: "PAYSTACK", storeId: companyId });
  const paid = await verifyPaystackTransaction(encodeURIComponent(reference), config.credentials as any).catch(() => null);
  if (paid?.status === "success" && paid.reference === reference) {
    await settleTravelPayment({ reference, paid: true, amount: Number(paid.amount || 0) / 100, currency: paid.currency, receipt: String(paid.id || "") || undefined });
  } else if (paid && ["failed", "reversed"].includes(paid.status)) {
    await settleTravelPayment({ reference, paid: false, reason: paid.gateway_response || "Declined" });
  }
  return booking.id;
}

/** Money the store received itself: cash, a bank transfer, its own till. */
export async function recordStaffPayment(input: { companyId: string; bookingId: string; amount: number; method: string; reference?: string | null; actor: Actor; scope?: Record<string, any> }) {
  const amount = money(input.amount);
  if (!(amount > 0)) throw new TravelError("Enter the amount received.");
  const typed = String(input.reference || "").trim().slice(0, 80);
  const change = await inTransaction(async (tx) => {
    const booking = await tx.booking.findFirst({ where: { id: input.bookingId, companyId: input.companyId, ...TRAVEL_WHERE, ...input.scope } });
    if (!booking) throw new TravelError("Booking not found.", 404);
    if (booking.status === "CANCELLED") throw new TravelError("This booking is cancelled. Restore it before recording a payment.", 409);
    const { balanceDue } = moneyOf(booking);
    if (amount > balanceDue + 0.01) throw new TravelError(`Only ${booking.currency || "KES"} ${balanceDue.toLocaleString("en-US")} is still due.`);
    const ref = typed ? `staff:${typed.toUpperCase()}` : `staff:${randomBytes(6).toString("hex")}`;
    if (typed && (await tx.booking.findFirst({ where: { companyId: input.companyId, paymentRefs: { has: ref } }, select: { id: true } }))) {
      throw new TravelError("A payment with this reference has already been recorded.", 409);
    }
    const at = new Date().toISOString();
    const entry: PaymentEntry = { type: "PAYMENT", ref, method: input.method, amount, status: "PAID", collectedBy: "STAFF", receipt: typed || undefined, by: input.actor.name, at, settledAt: at };
    const paid = await tx.booking.update({
      where: { id: booking.id },
      data: {
        payments: [...entriesOf(booking), entry] as any,
        paymentRefs: { push: ref },
        paymentMethod: input.method,
        ...(typed ? { paymentReference: typed } : {}),
        ...moneyOf({ ...booking, amountPaid: money((booking.amountPaid || 0) + amount) }),
        holdExpiresAt: null,
        auditLog: [...(Array.isArray(booking.auditLog) ? (booking.auditLog as any[]) : []), historyEntry(input.actor, "PAYMENT_RECORDED", { note: `${booking.currency || "KES"} ${amount.toLocaleString("en-US")} by ${input.method}${typed ? `, ${typed}` : ""}` })],
      },
    });
    if (booking.status === "PENDING") return { ...(await applyBookingChange(tx, input.companyId, booking.id, { status: "CONFIRMED" }, input.actor)), before: booking };
    const after = await tx.booking.update({ where: { id: booking.id }, data: queueTravelUpdate(paid, "PAYMENT_RECEIVED") });
    return { before: booking, after, changed: true };
  });
  announceBookingChange(change, input.actor);
  return change.after;
}

const refundedTotal = (entries: PaymentEntry[]) => {
  // Staff often send the money from the gateway's dashboard and record it here, and then the gateway
  // reports the same refund. The two are therefore compared, not added.
  const sum = (gateway: boolean) => entries.filter((e) => e.type === "REFUND" && (e.collectedBy !== "STAFF") === gateway).reduce((t, e) => t + e.amount, 0);
  return money(Math.max(sum(true), sum(false)));
};

async function addRefund(tx: Tx, booking: any, entry: PaymentEntry, actor: Actor) {
  // Refunds recorded before there was a list count as one made by staff.
  const known = entriesOf(booking);
  const earlier: PaymentEntry[] = (booking.refundAmount || 0) > 0 && !known.some((e) => e.type === "REFUND")
    ? [...known, { type: "REFUND", ref: `earlier-${booking.id}`, method: "MANUAL", amount: booking.refundAmount, status: "PAID", collectedBy: "STAFF", at: new Date(booking.refundedAt || booking.updatedAt).toISOString() }]
    : known;
  const payments = [...earlier, entry];
  const refundAmount = Math.min(refundedTotal(payments), money(booking.amountPaid || 0));
  const news = refundAmount > money(booking.refundAmount || 0);
  const next = { ...booking, ...moneyOf({ ...booking, refundAmount }) };
  return tx.booking.update({
    where: { id: booking.id },
    data: {
      payments: payments as any,
      ...moneyOf({ ...booking, refundAmount }),
      refundedAt: new Date(),
      refundReference: entry.receipt || entry.ref,
      auditLog: [...(Array.isArray(booking.auditLog) ? booking.auditLog : []), historyEntry(actor, "REFUND_RECORDED", { note: `${booking.currency || "KES"} ${entry.amount.toLocaleString("en-US")}${entry.receipt ? `, ${entry.receipt}` : ""}${entry.note ? `. ${entry.note}` : ""}` })],
      ...(news ? queueTravelUpdate(next, "REFUNDED", `Amount: ${booking.currency || "KES"} ${entry.amount.toLocaleString("en-US")}.`) : {}),
    },
  });
}

/** Money staff have already returned to the customer. Nothing is sent from here. */
export async function recordStaffRefund(input: { companyId: string; bookingId: string; amount: number; reference?: string | null; note?: string | null; actor: Actor; scope?: Record<string, any> }) {
  const amount = money(input.amount);
  if (!(amount > 0)) throw new TravelError("Enter the amount returned.");
  const after = await inTransaction(async (tx) => {
    const booking = await tx.booking.findFirst({ where: { id: input.bookingId, companyId: input.companyId, ...TRAVEL_WHERE, ...input.scope } });
    if (!booking) throw new TravelError("Booking not found.", 404);
    const left = money((booking.amountPaid || 0) - (booking.refundAmount || 0));
    if (amount > left + 0.01) throw new TravelError(`At most ${booking.currency || "KES"} ${left.toLocaleString("en-US")} can be refunded on this booking.`);
    return addRefund(tx, booking, {
      type: "REFUND", ref: `staff-refund:${randomBytes(6).toString("hex")}`, method: "MANUAL", amount, status: "PAID", collectedBy: "STAFF",
      receipt: String(input.reference || "").trim().slice(0, 80) || undefined, note: String(input.note || "").trim().slice(0, 300) || undefined, by: input.actor.name, at: new Date().toISOString(),
    }, input.actor);
  });
  sendSoon(after.id);
  void notifyTravelTeam({
    companyId: input.companyId, bookingId: after.id, eventType: "PAYMENT_REFUNDED", excludeUserId: input.actor.id,
    title: `Refund recorded: ${after.title}`, message: `${after.currency || "KES"} ${amount.toLocaleString("en-US")} for ${referenceOf(after)}, by ${input.actor.name}.${refundToSettle(after) > 0 ? ` ${after.currency || "KES"} ${refundToSettle(after).toLocaleString("en-US")} is still held.` : ""}`,
    key: `travel-refund-${after.id}-${after.updatedAt.getTime()}`,
  });
  return after;
}

/** A refund reported by the gateway. The store's credit goes back with it. */
export async function reconcileTravelRefund(input: { reference: string; amount: number; refundId: string; signedByStore?: string | null }) {
  if (!input.reference || !(input.amount > 0)) return { matched: false };
  const found = await findByReference(prisma, input.reference, input.signedByStore);
  if (!found) return { matched: false };
  const ref = `gateway-refund:${input.refundId}`;
  const after = await inTransaction(async (tx) => {
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: found.id } });
    const entries = entriesOf(booking);
    const payment = entries.find((e) => e.type === "PAYMENT" && e.ref === input.reference);
    if (entries.some((e) => e.ref === ref) || (input.signedByStore && payment && payment.collectedBy !== "STORE")) return null;
    const collectedBy = payment?.collectedBy === "STORE" || input.signedByStore ? "STORE" : "PLATFORM";
    if (collectedBy === "PLATFORM") {
      await deductTicketRefund(tx, { companyId: booking.companyId, reference: input.reference, currency: booking.currency || "KES", amount: input.amount, refundId: input.refundId, kind: KIND });
    }
    return addRefund(tx, booking, { type: "REFUND", ref, method: "PAYSTACK", amount: money(input.amount), status: "PAID", collectedBy, at: new Date().toISOString() }, { id: "system", name: "Payment gateway" });
  });
  if (after) sendSoon(after.id);
  return { matched: true };
}
