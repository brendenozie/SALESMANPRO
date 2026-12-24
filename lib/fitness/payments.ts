/**
 * lib/fitness/payments.ts
 *
 * Money for memberships, class places and personal sessions (ADR-037). Starting a payment proves nothing: a membership
 * starts, or a place is confirmed, only in `settleFitnessPayment`, after the gateway has confirmed, or when staff record
 * what they received. Every attempt and refund stays on the record (`payments`), and each is counted once.
 */
import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { creditTicketSale, deductTicketRefund, reportUncredited } from "@/lib/events/ticketSettlement";
import { acquireLock, releaseLock } from "@/lib/lock/distributed-lock";
import { getOrCreateStoreSettlementBalance, recordPaymentException, runBalanceTransaction } from "@/lib/payments/ledgerService";
import { initiateStkPush } from "@/lib/payments/mpesa";
import { initializePaystackTransaction, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { getAvailableStorePaymentMethods, resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { announceMembership, givePeriod, HOLD_EXPIRED } from "@/server/services/fitnessService";
import { contactOf } from "./members";
import { notifyFitnessTeam, queueFitnessUpdate, sendSoon, type FitnessRecord } from "./notifications";
import { entriesOf, FITNESS_BOOKING, FitnessError, formatDay, formatMoney, formatWhen, historyEntry, historyOf, money, moneyOf, SYSTEM, type Actor, type PaymentEntry } from "./rules";

type Tx = Prisma.TransactionClient;
/** JOIN starts a membership, RENEWAL adds a period, BALANCE pays what is owed. */
export type FitnessPurpose = "JOIN" | "RENEWAL" | "BALANCE";
type Entry = PaymentEntry & { purpose?: FitnessPurpose; expected?: number };
const KIND = "FITNESS";
/** How long an unanswered M-Pesa prompt stays on a phone. A second one in that time could charge twice. */
const PROMPT_MS = 90_000;
const PREFIX = { membership: "FITM", booking: "FITB" } as const;
export const isFitnessReference = (reference: string) => /^FIT[MB]-/.test(reference);

const table = (db: Tx | typeof prisma, kind: FitnessRecord) => (kind === "membership" ? db.fitnessMembership : db.booking) as any;
const include = (kind: FitnessRecord) => (kind === "membership" ? { plan: true, consumer: { select: { userId: true } } } : { consumer: { select: { userId: true } }, educator: { select: { userId: true } } });
const only = (kind: FitnessRecord) => (kind === "booking" ? FITNESS_BOOKING : {});
const nameOf = (kind: FitnessRecord, r: any): string => (kind === "membership" ? `${r.plan?.name || "Gym"} membership` : r.title || "Session");

/** What a membership has cost, brought in and still owes. Null when its money is on an order instead. */
export function membershipMoney(m: { status: string; price?: number | null; amountPaid?: number | null; refundAmount?: number | null }) {
  if (m.price === null || m.price === undefined) return null;
  return moneyOf({ status: m.status, totalPrice: m.price, amountPaid: m.amountPaid, refundAmount: m.refundAmount });
}

/** Which ways of paying online the gym has set up. */
export async function onlineMethods(companyId: string) {
  const { availableMethods } = await getAvailableStorePaymentMethods({ storeId: companyId }).catch(() => ({ availableMethods: [] as any[] }));
  const has = (provider: string) => availableMethods.some((m: any) => m.provider === provider);
  return { card: has("PAYSTACK"), mpesa: has("MPESA") };
}

/** What the member may pay now, and for what. */
function payable(kind: FitnessRecord, r: any, purpose: FitnessPurpose): number {
  if (kind === "booking") {
    const held = r.status === "PENDING" && r.holdExpiresAt && r.holdExpiresAt > new Date();
    if (!held && !["CONFIRMED", "ATTENDED", "COMPLETED", "NO_SHOW"].includes(r.status)) return 0;
    return moneyOf(r).balanceDue;
  }
  if (purpose === "RENEWAL") {
    if (!r.plan.isActive) throw new FitnessError("This plan is no longer sold. Please choose another one.", 409);
    if (!["ACTIVE", "EXPIRED", "CANCELLED"].includes(r.status)) throw new FitnessError("This membership cannot be renewed right now.", 409);
    return money(r.plan.price);
  }
  if (purpose === "JOIN") return r.status === "PENDING" ? money(Math.max(0, r.plan.price - (r.amountPaid || 0))) : 0;
  return membershipMoney(r)?.balanceDue || 0;
}

/** A signed-in visitor chooses a plan. Returns the membership to pay for, and what the payment is for. */
export async function openMembership(input: { companyId: string; consumerId: string; planId: string; autoRenew?: boolean; actor: Actor }) {
  const plan = await prisma.membershipPlan.findFirst({ where: { id: input.planId, companyId: input.companyId, isActive: true } });
  if (!plan) throw new FitnessError("This membership plan is no longer available.", 404);
  const company = await prisma.company.findUnique({ where: { id: input.companyId }, select: { currency: true } });
  const free = money(plan.price) <= 0;
  const outcome = await runBalanceTransaction(async (tx) => {
    // Written first, so two clicks take turns.
    await tx.consumer.update({ where: { id: input.consumerId }, data: { lastActive: new Date() } });
    const known = await tx.fitnessMembership.findMany({ where: { companyId: input.companyId, consumerId: input.consumerId, planId: plan.id }, orderBy: { createdAt: "desc" }, take: 50 });
    if (free && known.some((m) => m.status !== "PENDING")) throw new FitnessError("You have already used this free offer.", 409);
    const running = known.find((m) => m.status === "ACTIVE");
    if (running) return { id: running.id, purpose: "RENEWAL" as const, activated: false };
    if (known.some((m) => m.status === "SUSPENDED")) throw new FitnessError("Your membership is paused. Ask the gym to start it again.", 409);
    const waiting = known.find((m) => m.status === "PENDING" && !m.orderId);
    const id = waiting?.id || (await tx.fitnessMembership.create({
      data: {
        companyId: input.companyId, consumerId: input.consumerId, planId: plan.id, startDate: new Date(), endDate: new Date(), status: "PENDING", price: 0,
        currency: company?.currency || "KES", autoRenew: Boolean(input.autoRenew), history: [historyEntry(input.actor, "CREATED", "Website")] as any,
      },
    })).id;
    if (waiting) await tx.fitnessMembership.update({ where: { id }, data: { autoRenew: Boolean(input.autoRenew) } });
    if (!free) return { id, purpose: "JOIN" as const, activated: false };
    const { after } = await givePeriod(tx, id, input.actor);
    await tx.fitnessMembership.update({ where: { id }, data: queueFitnessUpdate(after, "ACTIVATED", `your ${plan.name} membership is active until ${formatDay(after.endDate)}.`) });
    return { id, purpose: "JOIN" as const, activated: true, after };
  });
  if (outcome.after) {
    await announceMembership(outcome.after, { title: `New member: ${input.actor.name}`, message: `${plan.name}, until ${formatDay(outcome.after.endDate)}.`, key: `fitness-join-${outcome.id}` });
  }
  return { id: outcome.id, purpose: outcome.purpose as FitnessPurpose, activated: outcome.activated, plan };
}

export async function startFitnessPayment(input: { companyId: string; kind: FitnessRecord; id: string; purpose?: FitnessPurpose; method: "PAYSTACK" | "MPESA"; phone?: string | null; returnUrl: string }) {
  const { kind, companyId } = input;
  const purpose = kind === "booking" ? "BALANCE" : input.purpose || "BALANCE";
  const lock = await acquireLock(`fitness-pay:${input.id}`, 45);
  if (!lock) throw new FitnessError("Your payment is already being processed. Please wait a moment.", 409);
  try {
    const record = await table(prisma, kind).findFirst({ where: { id: input.id, companyId, ...only(kind) }, include: include(kind) });
    if (!record) throw new FitnessError(kind === "membership" ? "Membership not found." : "Booking not found.", 404);
    const amount = payable(kind, record, purpose);
    if (amount <= 0) throw new FitnessError("There is nothing to pay right now.", 409);
    const currency = record.currency || (await prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }))?.currency || "KES";
    const waiting = (entriesOf(record) as Entry[]).find((p) => p.method === "MPESA" && p.status === "PENDING" && Date.now() - new Date(p.at).getTime() < PROMPT_MS);
    if (waiting && input.method === "MPESA") return { method: "MPESA" as const, reference: waiting.ref, amount: waiting.amount, currency, message: "Check your phone and enter your M-Pesa PIN." };

    const config = await resolvePaymentConfiguration({ purpose: "ORDER", provider: input.method, storeId: companyId }).catch((err) => {
      console.error("[FITNESS_PAYMENT_SETUP]", companyId, err?.message);
      return null;
    });
    const keys = config?.credentials as any;
    if (!config || !(input.method === "MPESA" ? keys?.consumerKey && keys?.shortcode : keys?.secretKey)) {
      throw new FitnessError(`This gym does not take ${input.method === "MPESA" ? "M-Pesa" : "card payments"} online yet. Choose another way to pay, or pay at the desk.`);
    }
    const collectedBy: PaymentEntry["collectedBy"] = config.credentialSource === "PLATFORM_DEFAULT" ? "PLATFORM" : "STORE";
    const save = (ref: string, charged: number) =>
      runBalanceTransaction(async (tx) => {
        const latest = await table(tx, kind).findUniqueOrThrow({ where: { id: record.id }, select: { payments: true } });
        const entry: Entry = { type: "PAYMENT", ref, method: input.method, amount: charged, status: "PENDING", collectedBy, at: new Date().toISOString(), purpose, expected: amount };
        await table(tx, kind).update({
          where: { id: record.id },
          data: { payments: [...entriesOf(latest), entry], paymentRefs: { push: ref }, currency, ...(kind === "booking" ? { paymentMethod: input.method, paymentReference: ref } : {}) },
        });
      });
    const reference = `${PREFIX[kind]}-${record.id.slice(-6).toUpperCase()}-${randomBytes(4).toString("hex").toUpperCase()}`;

    if (input.method === "MPESA") {
      if (currency !== "KES") throw new FitnessError(`M-Pesa takes Kenya shillings only, and this is priced in ${currency}.`);
      const phone = normalizePhoneNumber(input.phone || "");
      if (!/^254\d{9}$/.test(phone || "")) throw new FitnessError("Enter a valid M-Pesa phone number, for example 0712 345 678.");
      const charged = Math.max(1, Math.ceil(amount));
      const prompt = await initiateStkPush({
        phoneNumber: phone!, amount: charged, accountReference: reference.replace(/-/g, "").slice(0, 12), transactionDesc: kind === "membership" ? "Membership" : "Gym session", credentials: keys,
      }).catch((err: any) => {
        console.error("[FITNESS_MPESA_PROMPT]", companyId, err?.message);
        return null;
      });
      if (!prompt?.CheckoutRequestID || prompt.ResponseCode !== "0") throw new FitnessError("M-Pesa did not accept the request. Please try again in a moment.", 502);
      await save(prompt.CheckoutRequestID, charged);
      return { method: "MPESA" as const, reference: prompt.CheckoutRequestID as string, amount: charged, currency, message: "Check your phone and enter your M-Pesa PIN." };
    }

    const person = await contactOf(record.consumer?.userId);
    if (!person?.email) throw new FitnessError("An email address is needed to pay by card.");
    // Saved first, so the gateway's notice always finds its record.
    await save(reference, amount);
    const started = await initializePaystackTransaction({
      email: person.email, amount, currency, reference, callbackUrl: input.returnUrl, credentials: keys, metadata: { purpose: "FITNESS", companyId, kind, recordId: record.id },
    }).catch((err: any) => {
      console.error("[FITNESS_CARD_START]", companyId, err?.message);
      return null;
    });
    if (!started?.authorization_url) {
      await settleFitnessPayment({ reference, paid: false, reason: "The card page could not be opened" });
      throw new FitnessError("The card payment page could not be opened. Please try again in a moment.", 502);
    }
    return { method: "PAYSTACK" as const, reference, amount, currency, authorizationUrl: started.authorization_url as string };
  } finally {
    await releaseLock(lock);
  }
}

export async function findByReference(reference: string, companyId?: string | null): Promise<{ kind: FitnessRecord; record: any } | null> {
  if (!reference) return null;
  for (const kind of ["membership", "booking"] as const) {
    const record = await table(prisma, kind).findFirst({ where: { paymentRefs: { has: reference }, ...only(kind), ...(companyId ? { companyId } : {}) }, include: include(kind) });
    if (record) return { kind, record };
  }
  return null;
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

/** What a payment that has arrived does to the record. Returns the fields to save, and whether staff must step in. */
async function applyMoney(tx: Tx, kind: FitnessRecord, r: any, entry: Entry, amount: number, actor: Actor) {
  const amountPaid = money((r.amountPaid || 0) + amount);
  const text = formatMoney(r.currency, amount);
  if (kind === "membership") {
    const expected = entry.expected ?? entry.amount;
    const enough = amount >= expected - 1;
    const opens = enough && (entry.purpose === "RENEWAL" || (entry.purpose === "JOIN" && ["PENDING", "CANCELLED"].includes(r.status)));
    // Paid twice for the same start: the second one buys another period instead of disappearing.
    const again = enough && entry.purpose === "JOIN" && r.status === "ACTIVE";
    if ((opens || again) && r.status !== "SUSPENDED") {
      const { after, renewed } = await givePeriod(tx, r.id, actor, { note: `Paid ${text}`, extra: { price: money((r.status === "PENDING" ? r.amountPaid || 0 : r.price || 0) + expected), amountPaid } });
      const message = `we have received ${text}. Your ${r.plan.name} membership is ${renewed ? "renewed" : "active"} until ${formatDay(after.endDate)}.`;
      return { data: queueFitnessUpdate(after, renewed ? "RENEWED" : "ACTIVATED", message), stuck: false, what: renewed ? "Membership renewed" : "New member" };
    }
    const stuck = entry.purpose !== "BALANCE";
    return {
      data: {
        amountPaid, history: [...historyOf(r), historyEntry(actor, "PAYMENT_RECEIVED", text)],
        ...queueFitnessUpdate(r, "PAYMENT_RECEIVED", `we have received ${text} for your ${r.plan.name} membership.${stuck ? " The gym will contact you about the rest." : ""}`),
      },
      stuck, what: "Payment received",
    };
  }

  const audit = (action: string) => ({ auditLog: [...historyOf(r), historyEntry(actor, action, text)] });
  const what = `${r.title || "your session"}${r.startTime ? `, ${formatWhen(r.startTime)}` : ""}`;
  const late = r.status === "CANCELLED" && r.cancellationReason === HOLD_EXPIRED && r.classScheduleId;
  if (late) {
    // Money that arrives after the hold ran out takes the place again when it can.
    const cls = await tx.fitnessClassSchedule.update({ where: { id: r.classScheduleId }, data: { updatedAt: new Date() } });
    const twin = await tx.booking.findFirst({ where: { classScheduleId: cls.id, consumerId: r.consumerId, status: { in: ["CONFIRMED", "PENDING", "WAITLISTED"] } }, select: { id: true } });
    if (!cls.isCancelled && !twin && cls.startTime > new Date() && cls.bookedCount < cls.maxCapacity) {
      await tx.fitnessClassSchedule.update({ where: { id: cls.id }, data: { bookedCount: { increment: 1 } } });
      return { data: { status: "CONFIRMED", cancelledAt: null, cancellationReason: null, ...moneyOf({ ...r, status: "CONFIRMED", amountPaid }), ...audit("PAID"), ...queueFitnessUpdate(r, "CONFIRMED", `we have received ${text}. You are booked: ${what}.`) }, stuck: false, what: "Class booked" };
    }
  }
  if (r.status === "CANCELLED") {
    return { data: { ...moneyOf({ ...r, amountPaid }), ...audit("PAID"), ...queueFitnessUpdate(r, "PAID_NEEDS_HELP", `we have received ${text} for ${what}, but the place is no longer available. We have been told and will contact you.`) }, stuck: true, what: "Paid, but not booked" };
  }
  const confirms = r.status === "PENDING" && r.holdExpiresAt && amountPaid >= money(r.totalPrice || 0) - 1;
  const status = confirms ? "CONFIRMED" : r.status;
  return {
    data: {
      status, ...(confirms ? { holdExpiresAt: null } : {}), ...moneyOf({ ...r, status, amountPaid }), ...audit("PAID"),
      ...queueFitnessUpdate(r, confirms ? "CONFIRMED" : "PAYMENT_RECEIVED", confirms ? `we have received ${text}. You are booked: ${what}.` : `we have received ${text} for ${what}.`),
    },
    stuck: false, what: confirms ? "Class booked" : "Payment received",
  };
}

/** Applies a gateway's final answer once. Safe to repeat. */
export async function settleFitnessPayment(answer: Settlement): Promise<{ matched: boolean; repeated?: boolean; refused?: boolean; id?: string }> {
  const { reference } = answer;
  const found = await findByReference(reference, answer.signedByStore);
  if (!found) return { matched: false };
  const { kind, record } = found;
  const entry = (entriesOf(record) as Entry[]).find((p) => p.type === "PAYMENT" && p.ref === reference);
  if (!entry) return { matched: false };
  if (answer.signedByStore && entry.collectedBy !== "STORE") return { matched: true, refused: true, id: record.id };
  const currency = record.currency || "KES";
  const title = nameOf(kind, record);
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
    await table(tx, kind).update({ where: { id: latest.id }, data: { payments } });
    if (!answer.paid) return null;
    if (credit) await creditTicketSale(tx, sale);
    const { data, stuck, what } = await applyMoney(tx, kind, { ...latest, payments }, settled, amount, SYSTEM);
    return { after: await table(tx, kind).update({ where: { id: latest.id }, data, include: include(kind) }), stuck, what };
  });
  if (!outcome) return { matched: true, repeated: answer.paid, id: record.id };
  if (entry.collectedBy === "PLATFORM" && !credit && amount > 0) await reportUncredited(sale);
  await announceMoney(kind, outcome.after, outcome.what, amount, outcome.stuck, reference);
  return { matched: true, id: record.id };
}

async function announceMoney(kind: FitnessRecord, r: any, what: string, amount: number, stuck: boolean, reference: string, actor: Actor = SYSTEM) {
  const person = await contactOf(r.consumer?.userId);
  if (kind === "membership") await announceMembership(r);
  else sendSoon("booking", r.id);
  void notifyFitnessTeam({
    companyId: r.companyId, page: kind === "membership" ? "fitness-memberships" : "fitness-bookings", id: r.id, userIds: [r.educator?.userId], excludeUserId: actor.id,
    eventType: "PAYMENT_COMPLETED", severity: stuck ? "CRITICAL" : "INFO", title: `${what}: ${person?.name || nameOf(kind, r)}`,
    message: `${formatMoney(r.currency, amount)} for ${nameOf(kind, r)}.${stuck ? " It could not be completed automatically. Contact the member or refund them." : ""}`, key: `fitness-paid-${r.id}-${reference}`,
  });
}

/** Asks Paystack about a payment when the member comes back, in case its notice is late. */
export async function checkCardPayment(companyId: string, reference: string) {
  const found = await findByReference(reference, companyId);
  if (!found) throw new FitnessError("Payment not found.", 404);
  const entry = entriesOf(found.record).find((p) => p.ref === reference);
  if (entry?.status !== "PAID" && entry?.method === "PAYSTACK") {
    const config = await resolvePaymentConfiguration({ purpose: "ORDER", provider: "PAYSTACK", storeId: companyId });
    const paid = await verifyPaystackTransaction(encodeURIComponent(reference), config.credentials as any).catch(() => null);
    if (paid?.status === "success" && paid.reference === reference) {
      await settleFitnessPayment({ reference, paid: true, amount: Number(paid.amount || 0) / 100, currency: paid.currency, receipt: String(paid.id || "") || undefined });
    } else if (paid && ["failed", "reversed"].includes(paid.status)) {
      await settleFitnessPayment({ reference, paid: false, reason: paid.gateway_response || "Declined" });
    }
  }
  return found;
}

/** Money the gym received itself: cash, a bank transfer, its own till. */
export async function recordStaffPayment(input: { companyId: string; kind: FitnessRecord; id: string; amount: number; method: string; reference?: string | null; actor: Actor; scope?: Record<string, any> }) {
  const amount = money(input.amount);
  if (!(amount > 0)) throw new FitnessError("Enter the amount received.");
  const typed = String(input.reference || "").trim().slice(0, 80);
  const ref = typed ? `staff:${typed.toUpperCase()}` : `staff:${randomBytes(6).toString("hex")}`;
  const { after, what } = await runBalanceTransaction(async (tx) => {
    const r = await table(tx, input.kind).findFirst({ where: { id: input.id, companyId: input.companyId, ...only(input.kind), ...input.scope }, include: include(input.kind) });
    if (!r) throw new FitnessError(input.kind === "membership" ? "Membership not found." : "Booking not found.", 404);
    if (r.status === "CANCELLED") throw new FitnessError("This is cancelled, so no payment can be recorded for it.", 409);
    const starting = input.kind === "membership" && r.status === "PENDING";
    if (input.kind === "membership" && r.price === null && !starting) throw new FitnessError("This membership was sold through an order. Record the payment there.", 409);
    const due = starting ? payable("membership", r, "JOIN") : input.kind === "membership" ? membershipMoney(r)!.balanceDue : moneyOf(r).balanceDue;
    if (amount > due + 0.01) throw new FitnessError(due > 0 ? `Only ${formatMoney(r.currency, due)} is still due.` : "Nothing is due.", 409);
    if (typed) {
      const used = { companyId: input.companyId, paymentRefs: { has: ref } };
      if ((await tx.fitnessMembership.findFirst({ where: used, select: { id: true } })) || (await tx.booking.findFirst({ where: used, select: { id: true } }))) {
        throw new FitnessError("A payment with this reference has already been recorded.", 409);
      }
    }
    const at = new Date().toISOString();
    const entry: Entry = { type: "PAYMENT", ref, method: input.method, amount, status: "PAID", collectedBy: "STAFF", receipt: typed || undefined, by: input.actor.name, at, settledAt: at, purpose: starting ? "JOIN" : "BALANCE", expected: due };
    const payments = [...entriesOf(r), entry];
    await table(tx, input.kind).update({ where: { id: r.id }, data: { payments, paymentRefs: { push: ref } } });
    const { data, what } = await applyMoney(tx, input.kind, { ...r, payments }, entry, amount, input.actor);
    return { after: await table(tx, input.kind).update({ where: { id: r.id }, data, include: include(input.kind) }), what };
  });
  await announceMoney(input.kind, after, what, amount, false, ref, input.actor);
  return after;
}

const refundedTotal = (entries: PaymentEntry[]) => {
  // Staff often send the money from the gateway's dashboard and record it here, and then the gateway
  // reports the same refund. The two are therefore compared, not added.
  const sum = (gateway: boolean) => entries.filter((e) => e.type === "REFUND" && (e.collectedBy !== "STAFF") === gateway).reduce((t, e) => t + e.amount, 0);
  return money(Math.max(sum(true), sum(false)));
};

async function addRefund(tx: Tx, kind: FitnessRecord, r: any, entry: PaymentEntry, actor: Actor) {
  const before = money(r.refundAmount || 0);
  const refundAmount = Math.min(refundedTotal([...entriesOf(r), entry]), money(r.amountPaid || 0));
  // The same refund seen twice is kept for the record, but only the part that is news counts.
  const news = money(Math.max(0, refundAmount - before));
  const payments = [...entriesOf(r), { ...entry, amount: entry.amount, ...(news < entry.amount ? { status: news > 0 ? "PAID" : "FAILED", note: `${entry.note || ""} Already recorded in part or full`.trim() } : {}) }];
  const text = formatMoney(r.currency, entry.amount);
  const kept = { payments, refundAmount, ...(news > 0 ? queueFitnessUpdate(r, "REFUNDED", `a refund of ${text} for ${kind === "membership" ? `your ${nameOf(kind, r)}` : r.title || "your session"} has been recorded.`) : {}) };
  return table(tx, kind).update({
    where: { id: r.id },
    data: kind === "membership"
      ? { ...kept, history: [...historyOf(r), historyEntry(actor, "REFUND_RECORDED", text)] }
      : { ...kept, ...moneyOf({ ...r, refundAmount }), refundedAt: new Date(), refundReference: entry.receipt || entry.ref, auditLog: [...historyOf(r), historyEntry(actor, "REFUND_RECORDED", text)] },
    include: include(kind),
  });
}

/** Money staff have already returned. Nothing is sent from here, and the membership or booking is ended separately. */
export async function recordStaffRefund(input: { companyId: string; kind: FitnessRecord; id: string; amount: number; reference?: string | null; note?: string | null; actor: Actor; scope?: Record<string, any> }) {
  const amount = money(input.amount);
  if (!(amount > 0)) throw new FitnessError("Enter the amount returned.");
  const after = await runBalanceTransaction(async (tx) => {
    const r = await table(tx, input.kind).findFirst({ where: { id: input.id, companyId: input.companyId, ...only(input.kind), ...input.scope }, include: include(input.kind) });
    if (!r) throw new FitnessError(input.kind === "membership" ? "Membership not found." : "Booking not found.", 404);
    const left = money((r.amountPaid || 0) - (r.refundAmount || 0));
    if (amount > left + 0.01) throw new FitnessError(`At most ${formatMoney(r.currency, left)} can be refunded.`, 409);
    return addRefund(tx, input.kind, r, {
      type: "REFUND", ref: `staff-refund:${randomBytes(6).toString("hex")}`, method: "MANUAL", amount, status: "PAID", collectedBy: "STAFF",
      receipt: String(input.reference || "").trim().slice(0, 80) || undefined, note: String(input.note || "").trim().slice(0, 300) || undefined, by: input.actor.name, at: new Date().toISOString(),
    }, input.actor);
  });
  sendSoon(input.kind, after.id);
  return after;
}

/** A refund reported by the gateway. The store's credit goes back with it. */
export async function reconcileFitnessRefund(input: { reference: string; amount: number; refundId: string; signedByStore?: string | null }) {
  if (!input.reference || !(input.amount > 0)) return { matched: false };
  const found = await findByReference(input.reference, input.signedByStore);
  if (!found) return { matched: false };
  const ref = `gateway-refund:${input.refundId}`;
  const after = await runBalanceTransaction(async (tx) => {
    const r = await table(tx, found.kind).findUniqueOrThrow({ where: { id: found.record.id }, include: include(found.kind) });
    const entries = entriesOf(r);
    const payment = entries.find((e) => e.type === "PAYMENT" && e.ref === input.reference);
    if (!payment || entries.some((e) => e.ref === ref) || (input.signedByStore && payment.collectedBy !== "STORE")) return null;
    if (payment.collectedBy === "PLATFORM") {
      await deductTicketRefund(tx, { companyId: r.companyId, reference: input.reference, currency: r.currency || "KES", amount: input.amount, refundId: input.refundId, kind: KIND });
    }
    return addRefund(tx, found.kind, r, { type: "REFUND", ref, method: "PAYSTACK", amount: money(input.amount), status: "PAID", collectedBy: payment.collectedBy, at: new Date().toISOString() }, { id: "system", name: "Payment gateway" });
  });
  if (after) {
    sendSoon(found.kind, after.id);
    void notifyFitnessTeam({
      companyId: after.companyId, page: found.kind === "membership" ? "fitness-memberships" : "fitness-bookings", id: after.id, eventType: "PAYMENT_REFUNDED",
      title: `Refund: ${nameOf(found.kind, after)}`, message: `${formatMoney(after.currency, input.amount)} went back to the customer. End the membership or booking if it should stop.`, key: `fitness-refund-${after.id}-${input.refundId}`,
    });
  }
  return { matched: true };
}

/** The member's own payments, newest first, for their account and their receipts. */
export async function paymentsOf(companyId: string, consumerId: string) {
  const where = { companyId, consumerId };
  const [memberships, bookings] = await Promise.all([
    prisma.fitnessMembership.findMany({ where: { ...where, amountPaid: { gt: 0 } }, select: { id: true, payments: true, currency: true, plan: { select: { name: true } } }, take: 200 }),
    prisma.booking.findMany({ where: { ...where, ...FITNESS_BOOKING, amountPaid: { gt: 0 } }, select: { id: true, payments: true, currency: true, title: true }, take: 200 }),
  ]);
  const rows = (r: { id: string; payments: unknown; currency: string | null }, title: string) =>
    entriesOf(r).filter((e) => e.status === "PAID").map((e) => ({
      id: `${r.id}-${e.ref}`, title, type: e.type, amount: e.amount, currency: r.currency || "KES", method: e.collectedBy === "STAFF" ? e.method : e.method === "MPESA" ? "M-Pesa" : "Card", receipt: e.receipt || null, at: e.settledAt || e.at,
    }));
  return [...memberships.flatMap((m) => rows(m as any, `${m.plan.name} membership`)), ...bookings.flatMap((b) => rows(b as any, b.title || "Session"))].sort((a, b) => b.at.localeCompare(a.at));
}
