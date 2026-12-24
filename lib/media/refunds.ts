/**
 * lib/media/refunds.ts
 *
 * Refunds of content and memberships. A full refund closes the access that was bought.
 *
 * The store's balance follows the gateway. When the gateway sends money back, the store's credit is
 * taken back with it. When staff return the money themselves, the platform paid nothing out, so the
 * credit stays with the store.
 */
import prisma from "@/server/db/prismadb";
import { deductTicketRefund } from "@/lib/events/ticketSettlement";
import { NotificationService } from "@/lib/notifications/notificationService";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import { MEMBERSHIP, titleOf } from "./purchases";

export interface RefundEntry {
  /** The gateway's id, or one made for a refund recorded by staff. A repeat counts once. */
  id: string;
  amount: number;
  via: "GATEWAY" | "STAFF";
  at: string;
  by?: string;
  note?: string;
}

export const refundsOf = (record: { refunds?: unknown }): RefundEntry[] =>
  Array.isArray(record.refunds) ? (record.refunds as RefundEntry[]) : [];

/**
 * Staff often send the money from the gateway's own dashboard and record it here, and then the gateway
 * reports the same refund. The two are therefore compared, not added.
 */
export function refundedTotal(entries: RefundEntry[]) {
  const sum = (via: RefundEntry["via"]) => entries.filter((e) => e.via === via).reduce((total, e) => total + e.amount, 0);
  return Math.max(sum("GATEWAY"), sum("STAFF"));
}

type Refusal = { ok: false; status: number; message: string };
type Recorded = { ok: true; repeated: boolean; full: boolean; refunded: number };

async function record(accessId: string, entry: RefundEntry): Promise<Recorded | Refusal> {
  const outcome = await runBalanceTransaction(async (tx) => {
    const sale = await tx.contentAccess.findUnique({ where: { id: accessId } });
    if (!sale || sale.amount <= 0 || !["COMPLETED", "REFUNDED"].includes(sale.paymentStatus)) {
      return { ok: false as const, status: 409, message: "Only a paid purchase can be refunded." };
    }
    const before = refundsOf(sale);
    if (before.some((e) => e.id === entry.id)) {
      return { ok: true as const, repeated: true, full: sale.paymentStatus === "REFUNDED", refunded: refundedTotal(before), sale };
    }
    if (entry.via === "STAFF") {
      const left = Math.round((sale.amount - refundedTotal(before)) * 100) / 100;
      if (sale.paymentStatus === "REFUNDED" || left <= 0) return { ok: false as const, status: 409, message: "This has already been refunded." };
      if (entry.amount > left + 0.001) return { ok: false as const, status: 400, message: `At most ${sale.currency} ${left.toLocaleString()} is left to refund.` };
    } else if (sale.collectedBy === "PLATFORM" && sale.orderId) {
      await deductTicketRefund(tx, {
        companyId: sale.companyId,
        reference: sale.orderId,
        currency: sale.currency,
        amount: entry.amount,
        refundId: entry.id,
        kind: "MEDIA",
      });
    }
    const entries = [...before, entry];
    const refunded = refundedTotal(entries);
    const full = sale.paymentStatus === "REFUNDED" || refunded >= sale.amount - 0.01;
    await tx.contentAccess.update({
      where: { id: sale.id },
      data: { refunds: entries as any, ...(full ? { paymentStatus: "REFUNDED" } : {}) },
    });
    return { ok: true as const, repeated: false, full, refunded, sale };
  });
  if (!outcome.ok) return outcome;
  const { sale, ...result } = outcome;
  // A refund already closed by staff was announced then. The gateway's report of it is not news to the buyer.
  if (!result.repeated && sale.paymentStatus !== "REFUNDED") {
    announce(sale, entry, result.full).catch((err) => console.error("[MEDIA_REFUND_NOTICE]", accessId, err?.message));
  }
  return result;
}

/** Money staff have already returned to the customer. */
export async function recordStaffRefund(input: { companyId: string; accessId: string; amount?: number; requestId: string; by: string; note: string }) {
  const sale = await prisma.contentAccess.findFirst({ where: { id: input.accessId, companyId: input.companyId }, select: { id: true, amount: true, refunds: true } });
  if (!sale) return { ok: false as const, status: 404, message: "Payment not found in your store." };
  return record(sale.id, {
    id: `staff-${input.requestId}`,
    amount: input.amount ?? Math.round((sale.amount - refundedTotal(refundsOf(sale))) * 100) / 100,
    via: "STAFF",
    at: new Date().toISOString(),
    by: input.by,
    note: input.note,
  });
}

/** A refund reported by the gateway. `signedByStore` limits a store's own key to money that store collected. */
export async function reconcileContentRefund(input: { reference: string; amount: number; refundId: string; signedByStore?: string | null }) {
  if (!input.reference || !(input.amount > 0)) return { matched: false };
  const sale = await prisma.contentAccess.findFirst({
    where: { orderId: input.reference, ...(input.signedByStore ? { companyId: input.signedByStore, collectedBy: "STORE" } : {}) },
    select: { id: true },
  });
  if (!sale) return { matched: false };
  const result = await record(sale.id, { id: input.refundId, amount: input.amount, via: "GATEWAY", at: new Date().toISOString() });
  return { matched: true, full: result.ok && result.full };
}

async function announce(sale: { id: string; companyId: string; userId: string | null; customerId: string | null; contentType: string; contentId: string; currency: string }, entry: RefundEntry, full: boolean) {
  const [title, company, user] = await Promise.all([
    titleOf(sale),
    prisma.company.findUnique({ where: { id: sale.companyId }, select: { name: true } }),
    sale.userId ? prisma.user.findUnique({ where: { id: sale.userId }, select: { name: true, email: true } }) : null,
  ]);
  const amount = `${sale.currency} ${entry.amount.toLocaleString()}`;
  await NotificationService.publishEvent({
    eventType: "PAYMENT_REFUNDED",
    severity: "INFO",
    companyId: sale.companyId,
    title: `Refunded: ${title}`,
    message: `${amount} to ${user?.name || user?.email || "a customer"}${entry.by ? `, by ${entry.by}` : ", by the payment gateway"}.${full ? " Their access has ended." : " They keep access."}`,
    actionUrl: "/admin/media-subscriptions",
    resourceType: "payment",
    resourceId: sale.id,
    recipientPolicy: { type: "COMPANY_ADMINS" },
    channels: ["IN_APP"],
    idempotencyKey: `media-refund-${sale.id}-${entry.id}`,
  });
  const email = user?.email || sale.customerId;
  if (!email) return;
  const { deliverToCustomer } = await import("@/lib/services/bookingNotifier");
  const what = sale.contentType === MEMBERSHIP ? "membership" : "purchase";
  const delivery = await deliverToCustomer({
    companyId: sale.companyId,
    email,
    name: user?.name,
    subject: `${company?.name || "Your store"}: refund for ${title}`,
    text: `Hello${user?.name ? ` ${user.name}` : ""}, ${amount} has been refunded for your ${what} ${title}.${full ? " It is no longer open to you." : " You can still use it."}`,
    idempotencyKey: `media-refund-${sale.id}-${entry.id}`,
  });
  if (delivery.status !== "SENT") console.warn("[MEDIA_REFUND_NOTICE_NOT_SENT]", sale.id, delivery.status, delivery.error);
}
