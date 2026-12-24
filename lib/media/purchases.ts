/**
 * lib/media/purchases.ts
 *
 * Paying for one item or a membership. `ContentAccess` is the record of the payment and of the access
 * it buys: PENDING while M-Pesa waits for the customer, COMPLETED only once a gateway has confirmed.
 */
import prisma from "@/server/db/prismadb";
import { creditTicketSale, reportUncredited } from "@/lib/events/ticketSettlement";
import { resolveStoreBaseUrl } from "@/lib/blog/links";
import { acquireLock, releaseLock } from "@/lib/lock/distributed-lock";
import { NotificationService } from "@/lib/notifications/notificationService";
import { getOrCreateStoreSettlementBalance, runBalanceTransaction } from "@/lib/payments/ledgerService";
import { getPlatformMpesaCredentials, getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { getCompanyPaymentConfig } from "@/lib/paymentsv2/index";
import { initiateMpesaPayment } from "@/lib/paymentsv2/mpesa";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { mediaPath, toMediaKind } from "./catalogue";
import type { MediaViewer } from "./access";

export const MEMBERSHIP = "MEDIA_SUBSCRIPTION";
/** How long an unanswered M-Pesa prompt stays on a phone. A second one in that time could charge twice. */
const PROMPT_MS = 90_000;

/** Safe to show to the customer. */
export class PurchaseError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export interface Purchase {
  companyId: string;
  buyer: MediaViewer;
  /** Content kind, or MEMBERSHIP. */
  contentType: string;
  contentId: string;
  title: string;
  price: number;
  currency: string;
  method: string;
  phoneNumber?: string;
  reference?: string;
}

/** Which gateway account takes the money, and so who has to pass it on. */
type Collector = "PLATFORM" | "STORE";

async function chargeMpesa(p: Purchase): Promise<{ orderId: string; collectedBy: Collector }> {
  if (p.currency !== "KES") throw new PurchaseError(`M-Pesa takes Kenya shillings only, and this is priced in ${p.currency}.`);
  if (!/^254\d{9}$/.test(normalizePhoneNumber(p.phoneNumber || "") || "")) {
    throw new PurchaseError("Enter a valid M-Pesa phone number, for example 0712 345 678.");
  }
  const config = await getCompanyPaymentConfig(p.companyId);
  const own = config.provider === "mpesa";
  // Stores without a gateway of their own are collected for by the platform, whose M-Pesa keys sit one level down.
  const keys = own ? (config.credentials as any) : config.provider === "ghuba" ? (config.credentials as any)?.mpesa : null;
  if (!keys?.consumerKey || !keys?.shortcode) throw new PurchaseError("This store does not take M-Pesa yet. Please contact them to pay another way.");

  const prompt = await initiateMpesaPayment(
    { id: p.contentId, trackingNumber: `MEDIA-${p.contentId.slice(-6).toUpperCase()}`, totalFinalPrice: p.price },
    p.phoneNumber!,
    keys,
  ).catch((err: any) => {
    console.error("[MEDIA_MPESA_PROMPT]", p.companyId, err?.message);
    throw new PurchaseError("M-Pesa did not accept the request. Please try again in a moment.", 502);
  });
  if (!prompt?.CheckoutRequestID || prompt.ResponseCode !== "0") {
    throw new PurchaseError("M-Pesa did not accept the request. Please try again in a moment.", 502);
  }
  const platform = String(keys.shortcode) === String(getPlatformMpesaCredentials().shortcode);
  return { orderId: prompt.CheckoutRequestID, collectedBy: platform ? "PLATFORM" : "STORE" };
}

/** Confirms a card payment with Paystack. One payment buys one thing, once. */
async function confirmCard(p: Purchase): Promise<{ orderId: string; collectedBy: Collector }> {
  const reference = String(p.reference || "").trim();
  if (!reference || reference.length > 200) throw new PurchaseError("The payment reference is missing.");
  const config = await getCompanyPaymentConfig(p.companyId);
  const secretKey = (config.credentials as any)?.secretKey as string | undefined;
  if (!secretKey || !["paystack", "ghuba"].includes(config.provider)) throw new PurchaseError("This store does not take card payments yet.");

  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const paid = res?.ok ? (await res.json().catch(() => null))?.data : null;
  if (paid?.status !== "success") throw new PurchaseError("The card payment could not be confirmed.", 402);
  if (String(paid.currency || "").toUpperCase() !== p.currency.toUpperCase() || (paid.amount || 0) / 100 + 0.01 < p.price) {
    throw new PurchaseError("The card payment does not match the price.", 402);
  }
  const [access, order, payment] = await Promise.all([
    prisma.contentAccess.findFirst({ where: { orderId: reference }, select: { id: true } }),
    prisma.customerOrder.findFirst({ where: { OR: [{ transactionReference: reference }, { transactionId: reference }, { trackingNumber: reference }] }, select: { id: true } }),
    prisma.payment.findFirst({ where: { OR: [{ transactionId: reference }, { providerTransactionId: reference }] }, select: { id: true } }),
  ]);
  if (access || order || payment) throw new PurchaseError("This payment has already been used.", 409);
  return { orderId: reference, collectedBy: secretKey === getPlatformPaystackCredentials().secretKey ? "PLATFORM" : "STORE" };
}

/** Starts or completes a purchase. The caller has set the price from the database and checked that the buyer does not already have access. */
export async function startPurchase(p: Purchase) {
  const buyerId = p.buyer.id as string;
  const base = {
    companyId: p.companyId,
    userId: buyerId,
    customerId: p.buyer.email || undefined,
    contentType: p.contentType,
    contentId: p.contentId,
    amount: p.price,
    currency: p.currency,
    paymentMethod: p.price > 0 ? p.method : "FREE_PASS",
  };
  // Held while the gateway answers, so a double click or a replayed reference cannot buy twice.
  const lock = await acquireLock(`media-buy:${p.method === "CARD" && p.reference ? p.reference : `${buyerId}:${p.contentId}`}`, 60);
  if (!lock) throw new PurchaseError("Your payment is already being processed. Please wait a moment.", 409);
  try {
    if (p.price <= 0) {
      return prisma.contentAccess.create({ data: { ...base, paymentStatus: "PENDING", orderId: null } }).then((a) => settlePurchase(a.id, { paid: true }));
    }
    if (p.method === "MPESA") {
      const waiting = await prisma.contentAccess.findFirst({
        where: { userId: buyerId, contentId: p.contentId, paymentStatus: "PENDING", paymentMethod: "MPESA", createdAt: { gte: new Date(Date.now() - PROMPT_MS) } },
        orderBy: { createdAt: "desc" },
      });
      if (waiting) return waiting;
      const charge = await chargeMpesa(p);
      return await prisma.contentAccess.create({ data: { ...base, ...charge, paymentStatus: "PENDING" } });
    }
    if (p.method === "CARD") {
      const charge = await confirmCard(p);
      const record = await prisma.contentAccess.create({ data: { ...base, ...charge, paymentStatus: "PENDING" } });
      return await settlePurchase(record.id, { paid: true });
    }
    throw new PurchaseError("Choose M-Pesa or card to pay.");
  } finally {
    await releaseLock(lock);
  }
}

/** Applies a gateway's final answer once. Safe to repeat: a completed purchase is never changed. */
export async function settlePurchase(accessId: string, answer: { paid: boolean }) {
  const record = await prisma.contentAccess.findUniqueOrThrow({ where: { id: accessId } });
  // A repeated confirmation must not reopen what was refunded.
  if (["COMPLETED", "REFUNDED"].includes(record.paymentStatus)) return record;
  if (!answer.paid) return prisma.contentAccess.update({ where: { id: accessId }, data: { paymentStatus: "FAILED" } });

  const title = await titleOf(record);
  const sale = {
    companyId: record.companyId,
    reference: record.orderId || "",
    currency: record.currency,
    gross: record.amount,
    eventTitle: title,
    kind: "MEDIA",
    description: `${record.contentType === MEMBERSHIP ? "Membership" : "Content sale"}: ${title}`,
  };
  let credit = record.collectedBy === "PLATFORM" && record.amount > 0 && Boolean(record.orderId);
  if (credit) {
    // Opened outside the transaction, because a first balance counts the store's earlier sales.
    const balance = await getOrCreateStoreSettlementBalance(record.companyId);
    if (balance.currency !== record.currency) {
      credit = false;
      await reportUncredited(sale);
    }
  }
  const settled = await runBalanceTransaction(async (tx) => {
    const claim = await tx.contentAccess.updateMany({
      where: { id: accessId, paymentStatus: { notIn: ["COMPLETED", "REFUNDED"] } },
      data: { paymentStatus: "COMPLETED" },
    });
    if (claim.count === 0) return false;
    if (credit) await creditTicketSale(tx, sale);
    return true;
  });
  if (settled && record.amount > 0) {
    announce({ ...record, title }).catch((err) => console.error("[MEDIA_SALE_NOTICE]", accessId, err?.message));
  }
  return { ...record, paymentStatus: "COMPLETED" };
}

export async function titleOf(record: { contentType: string; contentId: string }): Promise<string> {
  const where = { where: { id: record.contentId }, select: { title: true } } as const;
  switch (record.contentType === MEMBERSHIP ? MEMBERSHIP : toMediaKind(record.contentType) || record.contentType) {
    case MEMBERSHIP:
      return (await prisma.membershipPlan.findUnique({ where: { id: record.contentId }, select: { name: true } }))?.name || "Membership";
    case "VIDEO":
      return (await prisma.video.findUnique(where))?.title || "Video";
    case "PHOTO_ALBUM":
      return (await prisma.photoAlbum.findUnique(where))?.title || "Gallery";
    case "CONTENT":
      return (await prisma.content.findUnique(where))?.title || "Content";
    case "PODCAST":
      return (await prisma.podcast.findUnique(where))?.title || "Episode";
    case "BLOG":
      return (await prisma.blog.findUnique(where))?.title || "Article";
    default:
      return "Content";
  }
}

/** Tells the store's team and the buyer. The dashboard shows the sale whether or not these arrive. */
async function announce(sale: { id: string; companyId: string; userId: string | null; customerId: string | null; contentType: string; contentId: string; amount: number; currency: string; title: string }) {
  const [company, user] = await Promise.all([
    prisma.company.findUnique({ where: { id: sale.companyId }, select: { name: true, slug: true, domain: true } }),
    sale.userId ? prisma.user.findUnique({ where: { id: sale.userId }, select: { name: true, email: true } }) : null,
  ]);
  const membership = sale.contentType === MEMBERSHIP;
  const amount = `${sale.currency} ${sale.amount.toLocaleString()}`;
  await NotificationService.publishEvent({
    eventType: "PAYMENT_COMPLETED",
    severity: "INFO",
    companyId: sale.companyId,
    title: membership ? `New member: ${sale.title}` : `Content sold: ${sale.title}`,
    message: `${user?.name || user?.email || "A customer"} paid ${amount}.`,
    actionUrl: "/admin/media-subscriptions",
    resourceType: "payment",
    resourceId: sale.id,
    recipientPolicy: { type: "COMPANY_ADMINS" },
    channels: ["IN_APP"],
    idempotencyKey: `media-sale-${sale.id}`,
  });

  const email = user?.email || sale.customerId;
  if (!email || !company) return;
  const kind = toMediaKind(sale.contentType);
  const path = membership || !kind ? "/media/products" : mediaPath(kind, sale.contentId);
  const { deliverToCustomer } = await import("@/lib/services/bookingNotifier");
  const delivery = await deliverToCustomer({
    companyId: sale.companyId,
    email,
    name: user?.name,
    subject: `${company.name}: ${membership ? "your membership is active" : "your purchase is ready"}`,
    text: `Hello ${user?.name || ""}`.trim() + `, we have received ${amount} for ${sale.title}. ${membership ? "Everything for members is open to you now." : "It is in your library whenever you want it."}`,
    actionUrl: `${resolveStoreBaseUrl(company)}${path}`,
    idempotencyKey: `media-receipt-${sale.id}`,
  });
  if (delivery.status !== "SENT") console.warn("[MEDIA_RECEIPT_NOT_SENT]", sale.id, delivery.status, delivery.error);
}
