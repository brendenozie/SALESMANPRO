/**
 * lib/properties/payments.ts
 *
 * Money for rent invoices and short stays. Starting a payment proves nothing: an invoice is paid, or a stay confirmed,
 * only in `settlePropertyPayment`, after the gateway has confirmed, or when staff record what they received. Each
 * attempt stays on the record (`payments`), is bound to it by its own reference, and is counted once.
 */
import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { creditTicketSale, deductTicketRefund, reportUncredited } from "@/lib/events/ticketSettlement";
import { acquireLock, releaseLock } from "@/lib/lock/distributed-lock";
import { NotificationService } from "@/lib/notifications/notificationService";
import { getOrCreateStoreSettlementBalance, recordPaymentException, runBalanceTransaction } from "@/lib/payments/ledgerService";
import { initiateStkPush } from "@/lib/payments/mpesa";
import { initializePaystackTransaction, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { getAvailableStorePaymentMethods, resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { entriesOf, money, type PaymentEntry } from "@/lib/travel/bookingRules";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { afterwards } from "./leads";
import { heldStays, overlaps, stayDetails } from "./stays";
import { clearPropertyCaches, PropertyError } from "./units";

type Tx = Prisma.TransactionClient;
export type PropertyBill = "RENT_INVOICE" | "BOOKING";
type Entry = PaymentEntry & { reference?: string };
const KIND = "PROPERTY";
/** How long an unanswered M-Pesa prompt stays on a phone. A second one in that time could charge twice. */
const PROMPT_MS = 90_000;
const PREFIX: Record<PropertyBill, string> = { RENT_INVOICE: "PRPR", BOOKING: "PRPS" };
export const isPropertyReference = (reference: string) => /^PRP[RS]-/.test(reference);

const PERSON = { select: { userId: true, user: { select: { name: true, email: true, phone: true } } } } as const;
const table = (db: Tx | typeof prisma, kind: PropertyBill) => (kind === "RENT_INVOICE" ? db.hostelFee : db.booking) as any;
const include = (kind: PropertyBill) => (kind === "RENT_INVOICE" ? { hostelMember: { include: { consumer: PERSON } }, room: { select: { roomNumber: true, block: { select: { name: true } } } } } : { consumer: PERSON });
const only = (kind: PropertyBill) => (kind === "BOOKING" ? { bookingType: "ACCOMMODATION_BOOKING" } : {});
const totalOf = (kind: PropertyBill, r: any) => money(kind === "RENT_INVOICE" ? r.totalAmount : r.totalPrice || r.price || 0);
const titleOf = (kind: PropertyBill, r: any): string => (kind === "RENT_INVOICE" ? `Rent invoice ${r.invoiceNumber}` : r.title || "Stay");
export const balanceOf = (kind: PropertyBill, r: any) => Math.max(0, money(totalOf(kind, r) - (r.amountPaid || 0)));
const formatMoney = (currency: string, amount: number) => `${currency} ${money(amount).toLocaleString("en-US")}`;

function contactOf(kind: PropertyBill, r: any) {
  const user = (kind === "RENT_INVOICE" ? r.hostelMember?.consumer : r.consumer)?.user;
  return { name: r.contactName || user?.name || "there", email: r.contactEmail || user?.email || null, phone: r.contactPhone || user?.phone || null };
}

/** The bill, for someone who may pay it. A rent invoice is its tenant's; a stay opens with its unguessable link. */
export async function findBill(companyId: string, kind: PropertyBill, id: string, userId?: string | null) {
  const record = await table(prisma, kind).findFirst({ where: { id, companyId, ...only(kind) }, include: include(kind) });
  if (!record) throw new PropertyError(kind === "RENT_INVOICE" ? "Rent invoice not found" : "Booking not found", 404);
  if (kind === "RENT_INVOICE") {
    if (!userId) throw new PropertyError("Sign in to pay your rent", 401);
    if (record.hostelMember?.consumer?.userId !== userId) throw new PropertyError("Rent invoice not found", 404);
  }
  return record;
}

export async function onlineMethods(companyId: string) {
  const { availableMethods } = await getAvailableStorePaymentMethods({ storeId: companyId }).catch(() => ({ availableMethods: [] as any[] }));
  const has = (provider: string) => availableMethods.some((m: any) => m.provider === provider);
  return { PAYSTACK: has("PAYSTACK"), MPESA: has("MPESA") };
}

const currencyOf = async (companyId: string, r: any) =>
  r.currency || (await prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }))?.currency || "KES";

export async function startPropertyPayment(input: { companyId: string; kind: PropertyBill; id: string; userId?: string | null; method: "PAYSTACK" | "MPESA"; phone?: string; email?: string; returnUrl: string }) {
  const { kind, companyId } = input;
  const lock = await acquireLock(`property-pay:${input.id}`, 45);
  if (!lock) throw new PropertyError("Your payment is already being processed. Please wait a moment", 409);
  try {
    const record = await findBill(companyId, kind, input.id, input.userId);
    const amount = balanceOf(kind, record);
    if (amount <= 0) throw new PropertyError("There is nothing left to pay", 409);
    if (kind === "BOOKING" && !["PENDING", "CONFIRMED"].includes(record.status)) throw new PropertyError("This booking can no longer be paid", 409);
    if (kind === "BOOKING" && record.status === "PENDING" && (await datesTaken(prisma, record))) throw new PropertyError("These dates were taken while the booking was unpaid. Choose other dates", 409);
    const currency = kind === "RENT_INVOICE" ? await currencyOf(companyId, {}) : await currencyOf(companyId, record);
    const waiting = (entriesOf(record) as Entry[]).find((p) => p.method === "MPESA" && p.status === "PENDING" && Date.now() - new Date(p.at).getTime() < PROMPT_MS);
    if (waiting && input.method === "MPESA") return { provider: "MPESA" as const, checkoutRequestId: waiting.ref, customerMessage: "Check your phone and enter your M-Pesa PIN" };

    const config = await resolvePaymentConfiguration({ purpose: "ORDER", provider: input.method, storeId: companyId }).catch((err) => {
      console.error("[PROPERTY_PAYMENT_SETUP]", companyId, err?.message);
      return null;
    });
    const keys = config?.credentials as any;
    if (!config || !(input.method === "MPESA" ? keys?.consumerKey && keys?.shortcode : keys?.secretKey)) {
      throw new PropertyError(`${input.method === "MPESA" ? "M-Pesa" : "Card payment"} is not available here yet. Choose another way to pay, or pay the office`);
    }
    const collectedBy: Entry["collectedBy"] = config.credentialSource === "PLATFORM_DEFAULT" ? "PLATFORM" : "STORE";
    const save = (ref: string, charged: number) =>
      runBalanceTransaction(async (tx) => {
        const latest = await table(tx, kind).findUniqueOrThrow({ where: { id: record.id }, select: { payments: true } });
        const entry: Entry = { type: "PAYMENT", ref, method: input.method, amount: charged, status: "PENDING", collectedBy, at: new Date().toISOString() };
        await table(tx, kind).update({ where: { id: record.id }, data: { payments: [...entriesOf(latest), entry], paymentRefs: { push: ref }, ...(kind === "BOOKING" ? { currency, paymentMethod: input.method, paymentReference: ref } : {}) } });
      });
    const reference = `${PREFIX[kind]}-${record.id.slice(-6).toUpperCase()}-${randomBytes(5).toString("hex").toUpperCase()}`;

    if (input.method === "MPESA") {
      if (currency !== "KES") throw new PropertyError(`M-Pesa takes Kenya shillings only, and this is priced in ${currency}`);
      const phone = normalizePhoneNumber(input.phone || "");
      if (!/^254\d{9}$/.test(phone || "")) throw new PropertyError("Enter a valid M-Pesa phone number, for example 0712 345 678");
      const charged = Math.max(1, Math.ceil(amount));
      const prompt = await initiateStkPush({ phoneNumber: phone!, amount: charged, accountReference: reference.replace(/-/g, "").slice(0, 12), transactionDesc: kind === "RENT_INVOICE" ? "Rent" : "Stay", credentials: keys }).catch((err: any) => {
        console.error("[PROPERTY_MPESA_PROMPT]", companyId, err?.message);
        return null;
      });
      if (!prompt?.CheckoutRequestID || prompt.ResponseCode !== "0") throw new PropertyError("M-Pesa did not accept the request. Please try again in a moment", 502);
      await save(prompt.CheckoutRequestID, charged);
      return { provider: "MPESA" as const, checkoutRequestId: prompt.CheckoutRequestID as string, customerMessage: "Check your phone and enter your M-Pesa PIN" };
    }

    const email = String(input.email || contactOf(kind, record).email || "").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new PropertyError("Enter an email address for the receipt");
    // Saved first, so the gateway's notice always finds its record.
    await save(reference, amount);
    const started = await initializePaystackTransaction({ email, amount, currency, reference, callbackUrl: input.returnUrl, credentials: keys, metadata: { purpose: KIND, companyId, kind, recordId: record.id } }).catch((err: any) => {
      console.error("[PROPERTY_CARD_START]", companyId, err?.message);
      return null;
    });
    if (!started?.authorization_url) {
      await settlePropertyPayment({ reference, paid: false, reason: "The card page could not be opened" });
      throw new PropertyError("The card payment page could not be opened. Please try again in a moment", 502);
    }
    return { provider: "PAYSTACK" as const, reference, authorizationUrl: started.authorization_url as string };
  } finally {
    await releaseLock(lock);
  }
}

async function findByReference(reference: string, companyId?: string | null): Promise<{ kind: PropertyBill; record: any } | null> {
  if (!reference) return null;
  for (const kind of ["RENT_INVOICE", "BOOKING"] as const) {
    const record = await table(prisma, kind).findFirst({ where: { paymentRefs: { has: reference }, ...only(kind), ...(companyId ? { companyId } : {}) }, include: include(kind) });
    if (record) return { kind, record };
  }
  return null;
}

/** Whether someone else has the dates of an unpaid stay whose half hour ran out. */
async function datesTaken(db: Tx | typeof prisma, booking: any) {
  const d = stayDetails(booking);
  if (!d.propertyId || !booking.startDate || !booking.endDate) return false;
  const variant = d.variantKey ? ({ key: d.variantKey, type: d.variantType || "" } as any) : null;
  const held = await heldStays(db, booking.companyId, d.propertyId, variant, booking.id);
  // Two holds cannot overlap, so another pending one means this one had run out.
  return held.some((b) => overlaps(b, booking.startDate, booking.endDate));
}

/** What a received amount does to the bill. */
async function applyMoney(tx: Tx, kind: PropertyBill, r: any, amount: number) {
  if (kind === "RENT_INVOICE") {
    const owed = balanceOf(kind, r);
    const applied = Math.min(amount, owed);
    const excess = money(amount - applied);
    // M-Pesa takes whole shillings, so a cent or two over is rounding, not an advance.
    if (excess >= 1) await tx.hostelMember.update({ where: { id: r.hostelMemberId }, data: { accountBalance: { increment: excess } } });
    return { data: { amountPaid: money((r.amountPaid || 0) + applied), status: applied >= owed ? "PAID" : "PARTIAL" }, excess: excess >= 1 ? excess : 0, stuck: false };
  }
  const amountPaid = money((r.amountPaid || 0) + amount);
  const balanceDue = Math.max(0, money(totalOf(kind, r) - amountPaid));
  const paid = { amountPaid, balanceDue, paymentStatus: balanceDue > 0 ? "PARTIALLY_PAID" : "PAID" };
  if (r.status !== "PENDING") return { data: paid, excess: 0, stuck: r.status !== "CONFIRMED" };
  const propertyId = stayDetails(r).propertyId;
  // Guests booking at the same moment write here too, so the database lets one of them through at a time.
  if (propertyId) await tx.marketplaceListings.update({ where: { id: propertyId }, data: { updatedAt: new Date() } }).catch(() => {});
  if (await datesTaken(tx, r)) return { data: paid, excess: 0, stuck: true };
  return { data: { ...paid, ...(balanceDue > 0 ? {} : { status: "CONFIRMED" }) }, excess: 0, stuck: false };
}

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
export async function settlePropertyPayment(answer: Settlement): Promise<{ matched: boolean; repeated?: boolean; refused?: boolean; id?: string }> {
  const { reference } = answer;
  const found = await findByReference(reference, answer.signedByStore);
  if (!found) return { matched: false };
  const { kind, record } = found;
  const entry = (entriesOf(record) as Entry[]).find((p) => p.type === "PAYMENT" && p.ref === reference);
  if (!entry) return { matched: false };
  if (answer.signedByStore && entry.collectedBy !== "STORE") return { matched: true, refused: true, id: record.id };
  const currency = await currencyOf(record.companyId, kind === "BOOKING" ? record : {});
  const title = titleOf(kind, record);
  if (answer.paid && answer.currency && answer.currency.toUpperCase() !== currency.toUpperCase()) {
    await recordPaymentException({ provider: KIND, reference, amount: answer.amount || 0, currency: answer.currency, exceptionType: "CURRENCY_MISMATCH", description: `${title} is priced in ${currency}, but ${answer.currency} was paid.` });
    return { matched: true, refused: true, id: record.id };
  }
  const amount = money(answer.amount ?? entry.amount);
  const sale = { companyId: record.companyId, reference, currency, gross: amount, eventTitle: title, kind: KIND, description: `${title}, payment ${reference}` };
  let credit = answer.paid && entry.collectedBy === "PLATFORM" && amount > 0;
  if (credit) {
    // Opened outside the transaction, because a first balance counts the store's earlier sales.
    const balance = await getOrCreateStoreSettlementBalance(record.companyId);
    if (balance.currency !== currency) credit = false;
  }
  const outcome = await runBalanceTransaction(async (tx) => {
    const latest = await table(tx, kind).findUniqueOrThrow({ where: { id: record.id }, include: include(kind) });
    const entries = entriesOf(latest) as Entry[];
    const at = entries.findIndex((p) => p.type === "PAYMENT" && p.ref === reference);
    if (at < 0 || entries[at].status === "PAID") return null;
    const settled: Entry = {
      ...entries[at], amount: answer.paid ? amount : entries[at].amount, status: answer.paid ? "PAID" : "FAILED",
      ...(answer.receipt ? { receipt: answer.receipt } : {}), ...(answer.reason ? { reason: answer.reason } : {}), settledAt: new Date().toISOString(),
    };
    const payments = entries.map((p, i) => (i === at ? settled : p));
    if (!answer.paid) {
      await table(tx, kind).update({ where: { id: latest.id }, data: { payments } });
      return null;
    }
    if (credit) await creditTicketSale(tx, sale);
    const { data, excess, stuck } = await applyMoney(tx, kind, latest, amount);
    return { after: await table(tx, kind).update({ where: { id: latest.id }, data: { ...data, payments }, include: include(kind) }), excess, stuck };
  });
  if (!outcome) return { matched: true, repeated: answer.paid, id: record.id };
  if (entry.collectedBy === "PLATFORM" && !credit && amount > 0) await reportUncredited(sale);
  await clearPropertyCaches(record.companyId);
  announce(kind, outcome.after, { amount, currency, reference, excess: outcome.excess, stuck: outcome.stuck, tellTeam: true });
  return { matched: true, id: record.id };
}

/** Tells the payer, and the office unless one of them recorded it. */
function announce(kind: PropertyBill, r: any, p: { amount: number; currency: string; reference: string; excess: number; stuck: boolean; tellTeam: boolean }) {
  afterwards((async () => {
    const company = await prisma.company.findUnique({ where: { id: r.companyId }, select: { id: true, name: true, slug: true } });
    const person = contactOf(kind, r);
    const balance = balanceOf(kind, r);
    const text = formatMoney(p.currency, p.amount);
    const unit = r.room?.roomNumber ? ` (unit ${r.room.roomNumber})` : "";
    const what = kind === "RENT_INVOICE" ? `invoice ${r.invoiceNumber}${unit}` : r.title || "your stay";
    const rest = p.stuck
      ? "The dates were taken before the payment arrived. We have been told and will contact you to change the dates or refund you."
      : balance > 0 ? `Balance: ${formatMoney(p.currency, balance)}.` : kind === "RENT_INVOICE" ? "It is fully paid." : "Your booking is confirmed.";
    if (person.email || person.phone) {
      await deliverToCustomer({
        companyId: r.companyId, name: person.name, email: person.email, phone: person.phone, subject: `Payment received: ${kind === "RENT_INVOICE" ? r.invoiceNumber : r.title || "your stay"}`,
        text: `Hello ${person.name}, we have received ${text} for ${what}. ${rest}${p.excess > 0 ? ` ${formatMoney(p.currency, p.excess)} was added to your account.` : ""}\n\n${company?.name || ""}`,
        idempotencyKey: `property-paid:${r.id}:${p.reference}`,
      });
    }
    if (!p.tellTeam) return;
    await NotificationService.publishEvent({
      eventType: "PAYMENT_COMPLETED", severity: p.stuck ? "CRITICAL" : "INFO", scope: "STORE", companyId: r.companyId,
      title: p.stuck ? `Paid, but the dates are taken: ${person.name}` : `Payment received: ${person.name}`,
      message: `${text} for ${what}.${p.stuck ? " Agree new dates with the guest or refund them." : ""}`,
      actionUrl: `/admin/${company?.slug || r.companyId}/${kind === "RENT_INVOICE" ? "property-fee-management" : "properties-dashboard"}`,
      resourceType: "payment", resourceId: r.id, recipientPolicy: { type: "COMPANY_ADMINS" }, channels: ["IN_APP", "EMAIL"], idempotencyKey: `property-paid:${r.id}:${p.reference}`,
    } as any);
  })());
}

/** When the payer comes back: what became of the payment. Card payments are asked about, in case the notice is late. */
export async function checkPropertyPayment(companyId: string, kind: PropertyBill, id: string, reference: string) {
  const load = () => table(prisma, kind).findFirst({ where: { id, companyId, paymentRefs: { has: reference }, ...only(kind) }, include: include(kind) });
  let record = await load();
  if (!record) throw new PropertyError("Payment not found", 404);
  const entry = (r: any) => (entriesOf(r) as Entry[]).find((p) => p.type === "PAYMENT" && p.ref === reference);
  const current = entry(record);
  if (current?.status === "PENDING") {
    if (current.method === "PAYSTACK") {
      const config = await resolvePaymentConfiguration({ purpose: "ORDER", provider: "PAYSTACK", storeId: companyId }).catch(() => null);
      const answer = config && (await verifyPaystackTransaction(encodeURIComponent(reference), config.credentials as any).catch(() => null));
      if (answer?.status === "success" && answer.reference === reference) {
        await settlePropertyPayment({ reference, paid: true, amount: Number(answer.amount || 0) / 100, currency: answer.currency, receipt: String(answer.id || "") || undefined });
      } else if (answer && ["failed", "reversed"].includes(answer.status)) {
        await settlePropertyPayment({ reference, paid: false, reason: answer.gateway_response || "Declined" });
      }
    } else {
      // The shared handler asks Safaricom about the prompt and settles it, exactly as for a callback.
      const { processMpesaCallback } = await import("@/lib/whatsapp/payments/mpesaCallbackHandler");
      await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: reference } } } as any, { attempts: 1 }).catch((err: any) => console.warn("[PROPERTY_MPESA_CHECK]", err?.message));
    }
    record = await load();
  }
  return { record, status: entry(record)?.status || "PENDING", reason: entry(record)?.reason };
}

/** Rent the office received itself: cash, a bank transfer, its own till. */
export async function recordRentPayment(input: { companyId: string; feeId: string; amount: number; method?: string; reference?: string; by?: string | null }) {
  const amount = money(input.amount);
  if (!(amount > 0)) throw new PropertyError("Enter the amount received");
  const typed = String(input.reference || "").trim().slice(0, 80).toUpperCase();
  const ref = typed ? `staff:${typed}` : `staff:${randomBytes(6).toString("hex")}`;
  const { after, excess } = await runBalanceTransaction(async (tx) => {
    const fee = await tx.hostelFee.findFirst({ where: { id: input.feeId, companyId: input.companyId }, include: include("RENT_INVOICE") as any });
    if (!fee) throw new PropertyError("Invoice not found", 404);
    if (balanceOf("RENT_INVOICE", fee) <= 0) throw new PropertyError("This invoice is already fully paid");
    if (typed && (await tx.hostelFee.findFirst({ where: { companyId: input.companyId, paymentRefs: { has: ref } }, select: { id: true } }))) throw new PropertyError(`A payment with reference ${typed} is already recorded`, 409);
    const entry: Entry = { type: "PAYMENT", ref, method: String(input.method || "CASH").slice(0, 30), amount, status: "PAID", collectedBy: "STAFF", ...(input.by ? { by: input.by } : {}), at: new Date().toISOString(), settledAt: new Date().toISOString() };
    const { data, excess } = await applyMoney(tx, "RENT_INVOICE", fee, amount);
    return { after: await tx.hostelFee.update({ where: { id: fee.id }, data: { ...data, payments: [...entriesOf(fee), entry] as any, paymentRefs: { push: ref } } as any, include: include("RENT_INVOICE") as any }), excess };
  });
  await clearPropertyCaches(input.companyId);
  announce("RENT_INVOICE", after, { amount, currency: await currencyOf(input.companyId, {}), reference: ref, excess, stuck: false, tellTeam: false });
  return { fee: after, excess };
}

/** The gateway says it returned money. */
export async function reconcilePropertyRefund(input: { reference: string; amount: number; refundId: string; signedByStore?: string | null }) {
  if (!input.reference || !(input.amount > 0)) return { matched: false };
  const found = await findByReference(input.reference, input.signedByStore);
  if (!found) return { matched: false };
  const { kind } = found;
  const ref = `gateway-refund:${input.refundId}`;
  await runBalanceTransaction(async (tx) => {
    const r = await table(tx, kind).findUniqueOrThrow({ where: { id: found.record.id } });
    const entries = entriesOf(r) as Entry[];
    const payment = entries.find((e) => e.type === "PAYMENT" && e.ref === input.reference);
    if (!payment || entries.some((e) => e.ref === ref) || (input.signedByStore && payment.collectedBy !== "STORE")) return;
    const amount = money(input.amount);
    if (payment.collectedBy === "PLATFORM") await deductTicketRefund(tx, { companyId: r.companyId, reference: input.reference, currency: await currencyOf(r.companyId, kind === "BOOKING" ? r : {}), amount, refundId: input.refundId, kind: KIND });
    const amountPaid = Math.max(0, money((r.amountPaid || 0) - amount));
    const refund: Entry = { type: "REFUND", ref, method: payment.method, amount, status: "PAID", collectedBy: payment.collectedBy, at: new Date().toISOString(), settledAt: new Date().toISOString() };
    await table(tx, kind).update({
      where: { id: r.id },
      data: {
        payments: [...entries, refund], amountPaid,
        ...(kind === "RENT_INVOICE" ? { status: amountPaid > 0 ? "PARTIAL" : r.dueDate < new Date() ? "OVERDUE" : "PENDING" } : { refundAmount: money((r.refundAmount || 0) + amount), refundedAt: new Date(), balanceDue: money(totalOf(kind, r) - amountPaid), paymentStatus: amountPaid > 0 ? "PARTIALLY_REFUNDED" : "REFUNDED" }),
      },
    });
  });
  await clearPropertyCaches(found.record.companyId);
  return { matched: true };
}

/** Money received for an invoice in a period. Invoices paid before payments were kept count when they were last changed. */
export function rentReceivedBetween(fee: { payments?: unknown; amountPaid?: number | null; updatedAt: Date }, from: Date, to: Date) {
  const entries = entriesOf(fee).filter((e) => e.status === "PAID");
  if (!entries.length) return fee.updatedAt >= from && fee.updatedAt < to ? fee.amountPaid || 0 : 0;
  return money(entries.reduce((sum, e) => {
    const at = new Date(e.settledAt || e.at);
    return at >= from && at < to ? sum + (e.type === "REFUND" ? -e.amount : e.amount) : sum;
  }, 0));
}
