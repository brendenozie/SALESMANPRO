import crypto from "crypto";
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import prisma from "@/server/db/prismadb";
import { syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { PaymentMethodType, PaymentStatus, OrderChannel } from "@prisma/client";
import { getPlatformPaystackCredentials, isMarketplaceOrder } from "@/lib/payments/resolver";
import { decryptSecret } from "@/lib/payments/decrypt";
import { NotificationService } from "@/lib/notifications/notificationService";
import { reconcileContentRefund } from "@/lib/media/refunds";
import { reconcileTravelRefund, settleTravelPayment } from "@/lib/travel/payments";
import { isFitnessReference, reconcileFitnessRefund, settleFitnessPayment } from "@/lib/fitness/payments";
import { isPropertyReference, reconcilePropertyRefund, settlePropertyPayment } from "@/lib/properties/payments";
import { reconcileEventTicketPayment, reconcileEventTicketRefund } from "@/lib/events/paymentReconciliation";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

// Bought from the platform, so only the platform's own Paystack account can confirm them.
const PLATFORM_PURPOSES = new Set(["AI_CREDIT_TOPUP", "EMAIL_CREDIT_TOPUP", "LISTING_CAPACITY", "SUBSCRIPTION", "SPONSOR_FUNDING"]);
const PLATFORM_REFERENCE = /^(SPON|AICRED|EMCRED|GHUBA-CAP)-/;

function isPlatformPurchase(data: any): boolean {
  const meta = data?.metadata || {};
  return (
    PLATFORM_PURPOSES.has(meta.purpose) ||
    PLATFORM_PURPOSES.has(meta.type) ||
    Boolean(meta.sponsorFundingId) ||
    PLATFORM_REFERENCE.test(String(data?.reference || ""))
  );
}

/**
 * What to keep with the payment. The payment service reads this record to decide who holds the money
 * and what the order unlocks, so from a store's account keep only Paystack's own fields and say that
 * the store holds the money.
 */
function paymentRecordOf(data: any, signedByStore: string | null) {
  if (!signedByStore) return data;
  const { id, reference, status, amount, fees, currency, channel, paid_at, gateway_response, customer, metadata } = data || {};
  return {
    id, reference, status, amount, fees, currency, channel, paid_at, gateway_response, customer, metadata,
    ownership: "MERCHANT_MANAGED",
    credentialSource: "MERCHANT_CONFIGURED",
  };
}

/** Whether a store's own Paystack account may confirm this order. The query has already matched the store. */
async function storeMaySettle(order: any, transactionId: string): Promise<boolean> {
  if (isMarketplaceOrder(order)) return false;
  // A transaction already recorded on another order must stay there.
  const elsewhere = await prisma.payment.findFirst({
    where: { transactionId, orderId: { not: order.id } },
    select: { id: true },
  });
  return !elsewhere;
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-paystack-signature");

    if (!signature) {
      console.warn("❌ [PAYSTACK_WEBHOOK_REJECTED] Missing x-paystack-signature header");
      return new NextResponse("Missing signature", { status: 400 });
    }

    const paystackCreds = getPlatformPaystackCredentials();
    const platformSecret = paystackCreds.secretKey || process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || "";

    let isVerified = false;
    // Set when a store's own secret signed this, so it can only settle that store's own records.
    let signedByStore: string | null = null;

    if (platformSecret) {
      const computedPlatform = crypto
        .createHmac("sha512", platformSecret)
        .update(rawBody)
        .digest("hex");

      if (computedPlatform === signature) {
        isVerified = true;
      }
    }

    let event: any = null;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return new NextResponse("Invalid JSON body", { status: 400 });
    }

    // Fallback: If not verified with platform secret, check merchant-specific secret
    if (!isVerified) {
      try {
        const ref = String(event?.data?.reference || "");
        const storeIdFromMeta = event?.data?.metadata?.storeId || event?.data?.metadata?.companyId;

        const order = ref
          ? await prisma.customerOrder.findFirst({
            where: {
              OR: [
                { trackingNumber: ref },
                { transactionReference: ref },
                ...(event?.data?.metadata?.orderId ? [{ id: event.data.metadata.orderId }] : []),
              ],
            },
            select: { companyId: true },
          })
          : null;

        const targetCompanyId = order?.companyId || storeIdFromMeta;

          if (targetCompanyId) {
            const companyWithSettings = await prisma.company.findUnique({
              where: { id: targetCompanyId },
              select: { PaymentSettings: true },
            });
            const storeSettings = companyWithSettings?.PaymentSettings;

              if (storeSettings?.isPaystackEnabled) {
                const merchantSecret = storeSettings.paystackSecret_encrypted
                  ? decryptSecret(storeSettings.paystackSecret_encrypted, storeSettings.paystackSecret_iv, storeSettings.paystackSecret_tag)
                  : storeSettings.paystackSecretKey;

                  if (merchantSecret) {
                    const computedMerchant = crypto
                      .createHmac("sha512", merchantSecret)
                      .update(rawBody)
                      .digest("hex");

                      if (computedMerchant === signature) {
                        isVerified = true;
                        signedByStore = targetCompanyId;
                        console.log(`✅ [PAYSTACK_WEBHOOK] Verified using merchant-configured secret for store ${targetCompanyId}`);
                      }
                    }
                  }
                }
              } catch (err: any) {
                console.warn("⚠️ [PAYSTACK_WEBHOOK] Could not verify merchant secret (falling through to signature rejection):", err?.message);
              }
            }

            if (!isVerified) {
              console.warn("❌ [PAYSTACK_WEBHOOK_REJECTED] Invalid signature for platform and merchant credentials");
              return new NextResponse("Invalid signature", { status: 400 });
            }

            // Helper to guard MongoDB ObjectID format
            const isMongoId = (str?: string | null): boolean => Boolean(str && /^[0-9a-fA-F]{24}$/.test(str));

            // Added to every lookup below, so a store's own account finds only that store's records.
            const ownedBySigner = signedByStore ? { companyId: signedByStore } : {};
            const refuseStore = () => {
              console.warn(`❌ [PAYSTACK_WEBHOOK_REJECTED] Store ${signedByStore} may not confirm this payment`);
              return new NextResponse("Not allowed for this account", { status: 403 });
            };

            if (event.event === "charge.success") {
              const data = event.data;
              if (signedByStore && isPlatformPurchase(data)) return refuseStore();
              const reference = String(data.reference || "");
              const amountInUnits = Number(data.amount) / 100;
              const feeInUnits = data.fees ? Number(data.fees) / 100 : 0;
              const purpose = data.metadata?.purpose;

              // =========================================================================
              // 0. SPONSOR FUNDING DEPOSIT AUTO-VERIFICATION (SPON-*)
              // =========================================================================
              if (reference.startsWith("SPON-") || data.metadata?.sponsorFundingId) {
                try {
                  const { autoVerifySponsorFundingByReference } = await import("@/lib/benefits/fundingService");
                  const verified = await autoVerifySponsorFundingByReference({
                    paymentReference: reference,
                    providerTransactionId: String(data.id || reference),
                    paidAmount: amountInUnits,
                  });
                  if (verified) {
                    return NextResponse.json({ ok: true, message: "Sponsor funding verified and credited" });
                  }
                } catch (sponErr: any) {
                  console.warn("[PAYSTACK_WEBHOOK] Sponsor funding auto-verify warning:", sponErr?.message || sponErr);
                }
              }

              // =========================================================================
              // 1. AI CREDIT TOP-UP RECONCILIATION
              // =========================================================================
              if (purpose === "AI_CREDIT_TOPUP" || reference.startsWith("AICRED-")) {
                const aiTx = await prisma.aICreditTransaction.findFirst({
                  where: {
                    OR: [
                      { referenceId: reference },
                      { idempotencyKey: reference },
                      ...(data.metadata?.transactionId && isMongoId(data.metadata.transactionId)
                        ? [{ id: data.metadata.transactionId }]
                        : []),
                    ],
                  },
                });

                if (aiTx) {
                  if (aiTx.status === "COMPLETED") {
                    return NextResponse.json({ ok: true, message: "AI credits already allocated" });
                  }

                  const creditsToAdd = aiTx.amount;

                  await prisma.$transaction(async (tx) => {
                    const updated = await tx.company.update({
                      where: { id: aiTx.companyId },
                      data: {
                        aiCreditBalance: { increment: creditsToAdd },
                      },
                      select: { aiCreditBalance: true },
                    });

                    await tx.aICreditTransaction.update({
                      where: { id: aiTx.id },
                      data: {
                        status: "COMPLETED",
                        balanceAfter: updated.aiCreditBalance,
                        metadata: {
                          ...(aiTx.metadata as any || {}),
                          paystackId: data.id,
                          paystackReference: reference,
                          amountPaid: amountInUnits,
                          paidAt: data.paid_at || new Date().toISOString(),
                        },
                      },
                    });

                    await tx.whatsAppAIConfig.upsert({
                      where: { companyId: aiTx.companyId },
                      update: { enabled: true },
                      create: { companyId: aiTx.companyId, enabled: true },
                    });
                  });

                  console.log(`✅ [PAYSTACK_WEBHOOK] Allocated ${creditsToAdd} AI credits to company ${aiTx.companyId} via Paystack.`);
                  return NextResponse.json({ ok: true, type: "AI_CREDIT_TOPUP" });
                }
              }

              // =========================================================================
              // 1A. EMAIL CREDIT TOP-UP RECONCILIATION
              // =========================================================================
              if (purpose === "EMAIL_CREDIT_TOPUP" || reference.startsWith("EMCRED-")) {
                const emailTx = await prisma.emailCreditTransaction.findFirst({
                  where: {
                    OR: [
                      { gatewayRef: reference },
                      { idempotencyKey: reference },
                      ...(data.metadata?.transactionId && isMongoId(data.metadata.transactionId)
                        ? [{ id: data.metadata.transactionId }]
                        : []),
                    ],
                  },
                });

                if (emailTx) {
                  if (emailTx.status === "COMPLETED") {
                    return NextResponse.json({
                      ok: true,
                      message: "Email credits already allocated",
                    });
                  }

                  const { EmailUsageEngine } = await import(
                    "@/lib/email/usage/emailUsageEngine"
                  );
                  const snapshot = (emailTx.packageSnapshot as any) || {};
                  const creditsToAdd = Math.abs(emailTx.creditsDelta);

                  await EmailUsageEngine.fulfillVerifiedTopUp({
                    companyId: emailTx.companyId,
                    pendingTransactionId: emailTx.id,
                    packageId: emailTx.packageId,
                    packageSnapshot: snapshot,
                    credits: creditsToAdd,
                    amountPaid: Number(amountInUnits || emailTx.amountPaid || 0),
                    currency: emailTx.currency || data.currency || "KES",
                    gateway: "PAYSTACK",
                    gatewayRef: reference,
                    receiptNumber: String(data.id || reference),
                    userId: emailTx.userId,
                    expiryMode: snapshot.expiryMode || undefined,
                    expiryDays: snapshot.expiryDays ?? null,
                    idempotencyKey: emailTx.idempotencyKey,
                  });

                  console.log(
                    `✅ [PAYSTACK_WEBHOOK] Allocated ${creditsToAdd} email credits to company ${emailTx.companyId} via Paystack.`
                  );
                  return NextResponse.json({ ok: true, type: "EMAIL_CREDIT_TOPUP" });
                }
              }

              // =========================================================================
              // 1B. GHUBA MARKETPLACE LISTING CAPACITY UPGRADES
              // =========================================================================
              if (purpose === "LISTING_CAPACITY" || reference.startsWith("GHUBA-CAP-") || data.metadata?.type === "LISTING_CAPACITY") {
                // The purchase was recorded before the customer was sent to Paystack.
                const purchase = await prisma.listingCapacityPurchase.findUnique({ where: { reference } });

                if (purchase) {
                  const { companyId, slotsGranted } = purchase;
                  const { completeCapacityPurchase } = await import("@/lib/marketplace/listingCapacityService");
                  await completeCapacityPurchase({
                    companyId,
                    reference,
                    amountPaid: amountInUnits,
                    currency: data.currency || "KES",
                    packageId: purchase.packageId || undefined,
                    slotsGranted,
                    gateway: "PAYSTACK",
                    userId: purchase.userId || undefined,
                    receiptNumber: `PAYSTACK-${data.id}`,
                    metadata: {
                      paystackId: data.id,
                      paidAt: data.paid_at,
                      customerEmail: data.customer?.email,
                    },
                  });

                  console.log(`✅ [PAYSTACK_WEBHOOK] Allocated ${slotsGranted} marketplace listing slots to company ${companyId}`);
                  return NextResponse.json({ ok: true, type: "LISTING_CAPACITY" });
                }
              }

              // =========================================================================
              // 2. SUBSCRIPTION RECONCILIATION
              // =========================================================================
              // A store's order may name one of its own plans; that is not a platform subscription.
              if (!signedByStore && (purpose === "SUBSCRIPTION" || data.metadata?.planId)) {
                const subId = data.metadata?.subscriptionId;
                const companyId = data.metadata?.companyId;

                const sub = subId
                  ? await prisma.subscriptionCompany.findUnique({ where: { id: subId } })
                  : await prisma.subscriptionCompany.findFirst({
                    where: { companyId, status: "AWAITING_CONFIRMATION" },
                  });

                if (sub) {
                  const existingSubPayment = await prisma.subscriptionPayment.findFirst({
                    where: { gatewayRef: reference, subscriptionId: sub.id },
                  });
                  if (existingSubPayment) {
                    console.log(`ℹ️ [PAYSTACK_WEBHOOK] Subscription payment ${reference} already processed (idempotent skip).`);
                    return NextResponse.json({ ok: true, type: "SUBSCRIPTION", alreadyProcessed: true });
                  }

                  const billingPeriod = data.metadata?.billingPeriod || sub.billingCycle || "MONTHLY";
                  const renewalDate = new Date();
                  if (billingPeriod === "ANNUALLY") {
                    renewalDate.setFullYear(renewalDate.getFullYear() + 1);
                  } else {
                    renewalDate.setMonth(renewalDate.getMonth() + 1);
                  }

                  await prisma.$transaction(async (tx) => {
                    await tx.subscriptionCompany.update({
                      where: { id: sub.id },
                      data: {
                        status: "ACTIVE",
                        gateway: "PAYSTACK",
                        renewalDate,
                      },
                    });

                    await tx.subscriptionPayment.create({
                      data: {
                        subscriptionId: sub.id,
                        amount: amountInUnits,
                        currency: data.currency || "KES",
                        gateway: "PAYSTACK",
                        gatewayRef: reference,
                        status: "SUCCESS",
                        type: "RENEWAL",
                        paidAt: data.paid_at ? new Date(data.paid_at) : new Date(),
                      },
                    });

                    await tx.company.update({
                      where: { id: sub.companyId },
                      data: { hasWebsite: true },
                    });
                  });

                  await revalidateCompanyCache(sub.companyId);
                  console.log(`✅ [PAYSTACK_WEBHOOK] Subscription activated for company ${sub.companyId}.`);
                  return NextResponse.json({ ok: true, type: "SUBSCRIPTION" });
                }
              }

              // =========================================================================
              // 2B. NONPROFIT DONATION RECONCILIATION
              // =========================================================================
              if (purpose === "NONPROFIT_DONATION" || reference.startsWith("DON-")) {
                const { reconcileNonprofitDonation } = await import("@/lib/nonprofit/donationSettlement");
                const settled = await reconcileNonprofitDonation({
                  reference,
                  donationId: data.metadata?.donationId,
                  gateway: "PAYSTACK",
                  isSuccess: true,
                  amountPaid: amountInUnits,
                  receiptNumber: `PAYSTACK-${data.id}`,
                  companyId: signedByStore,
                });

                if (settled.matched) {
                  console.log(`✅ [PAYSTACK_WEBHOOK] Nonprofit donation ${reference} settled.`);
                  return NextResponse.json({
                    ok: true,
                    type: "NONPROFIT_DONATION",
                    alreadyProcessed: settled.alreadyProcessed,
                  });
                }
              }

              // =========================================================================
              // 2C. TRAVEL PACKAGE BOOKING RECONCILIATION
              // =========================================================================
              if (purpose === "TRAVEL_BOOKING" || reference.startsWith("TRV-")) {
                const trip = await settleTravelPayment({
                  reference, paid: true, amount: amountInUnits, currency: data.currency, receipt: String(data.id || "") || undefined, signedByStore,
                });
                if (trip.refused && signedByStore) return refuseStore();
                if (trip.matched) return NextResponse.json({ ok: true, type: "TRAVEL_BOOKING", alreadyProcessed: Boolean(trip.repeated) });
              }

              // =========================================================================
              // 2D. GYM MEMBERSHIPS, CLASSES AND SESSIONS
              // =========================================================================
              if (isFitnessReference(reference)) {
                const gym = await settleFitnessPayment({
                  reference, paid: true, amount: amountInUnits, currency: data.currency, receipt: String(data.id || "") || undefined, signedByStore,
                });
                if (gym.refused && signedByStore) return refuseStore();
                if (gym.matched) return NextResponse.json({ ok: true, type: "FITNESS", alreadyProcessed: Boolean(gym.repeated) });
              }

              // =========================================================================
              // 2E. RENT INVOICES AND SHORT STAYS
              // =========================================================================
              if (isPropertyReference(reference)) {
                const rent = await settlePropertyPayment({
                  reference, paid: true, amount: amountInUnits, currency: data.currency, receipt: String(data.id || "") || undefined, signedByStore,
                });
                if (rent.refused && signedByStore) return refuseStore();
                if (rent.matched) return NextResponse.json({ ok: true, type: "PROPERTY", alreadyProcessed: Boolean(rent.repeated) });
              }

              // =========================================================================
              // 3. CUSTOMER ORDER RECONCILIATION
              // =========================================================================
              const order = await prisma.customerOrder.findFirst({
                where: {
                  ...ownedBySigner,
                  OR: [
                    { trackingNumber: reference },
                    { transactionReference: reference },
                    ...(data.metadata?.orderId && isMongoId(data.metadata.orderId)
                      ? [{ id: data.metadata.orderId }]
                      : []),
                  ],
                },
              });

              if (order) {
                if (signedByStore && !(await storeMaySettle(order, String(data.id || reference)))) return refuseStore();
                const expected = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
                if (expected > 0 && amountInUnits < expected - 1) {
                  await prisma.customerOrder.update({
                    where: { id: order.id },
                    data: {
                      paymentStatus: PaymentStatus.PENDING,
                      notes: `${order.notes || ""} [Paystack Underpayment: Received KES ${amountInUnits}, Expected KES ${expected}]`.trim(),
                    },
                  });

                  if (order.companyId) {
                    NotificationService.publishEvent({
                      title: "Paystack Underpayment",
                      message: `Paystack underpayment detected for Order #${order.trackingNumber || order.id.slice(-6)}. Received KES ${amountInUnits}, Expected KES ${expected}.`,
                      eventType: "PAYMENT_FAILED",
                      severity: "WARNING",
                      companyId: order.companyId,
                      actionUrl: `/admin/orders?orderId=${order.id}`,
                      resourceType: "payment",
                      resourceId: reference,
                      recipientPolicy: {
                        type: "STORE_STAFF",
                      },
                      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
                      idempotencyKey: `pay_${reference}_underpayment`,
                    }).catch((notifErr) => {
                      console.warn("[paystackWebhook] Underpayment notification error:", notifErr?.message || notifErr);
                    });
                  }

                  return NextResponse.json({ ok: false, error: "Underpayment detected" }, { status: 400 });
                }

                await syncAuthoritativePayment({
                  orderId: order.id,
                  transactionId: String(data.id || reference),
                  providerTransactionId: String(data.id),
                  internalReference: reference,
                  amount: amountInUnits,
                  feeAmount: feeInUnits,
                  currency: data.currency || "KES",
                  provider: PaymentMethodType.PAYSTACK,
                  channel: order.channel || OrderChannel.WEBSITE,
                  status: PaymentStatus.COMPLETED,
                  companyId: order.companyId,
                  metadata: paymentRecordOf(data, signedByStore),
                  paidAt: data.paid_at ? new Date(data.paid_at) : new Date(),
                });

                console.log(`✅ [PAYSTACK_WEBHOOK] Order ${order.trackingNumber || order.id} marked as PAID.`);
                return NextResponse.json({ ok: true, type: "ORDER" });
              }

              // Reconcile EventTicketPurchase if no CustomerOrder matched
              const eventReconcile = await reconcileEventTicketPayment({
                references: [reference, data.metadata?.orderId, data.metadata?.trackingNumber],
                transactionId: String(data.id || reference),
                paymentMethod: "paystack",
                status: "PAID",
                paidAmount: amountInUnits,
                companyId: signedByStore,
              });
              if (eventReconcile.matched) {
                return NextResponse.json({
                  ok: !eventReconcile.underpaid,
                  type: "EVENT_TICKET",
                  updatedCount: eventReconcile.updatedCount,
                });
              }

              console.warn(`⚠️ [PAYSTACK_WEBHOOK] No match found for Paystack reference: ${reference}`);
            } else if (event.event === "charge.failed") {
              const data = event.data;
              const reference = String(data?.reference || "");
              if (isFitnessReference(reference)) {
                await settleFitnessPayment({ reference, paid: false, reason: data?.gateway_response || "Declined", signedByStore });
                return NextResponse.json({ ok: true, type: "CHARGE_FAILED" });
              }
              if (isPropertyReference(reference)) {
                await settlePropertyPayment({ reference, paid: false, reason: data?.gateway_response || "Declined", signedByStore });
                return NextResponse.json({ ok: true, type: "CHARGE_FAILED" });
              }
              if (reference.startsWith("TRV-")) {
                await settleTravelPayment({ reference, paid: false, reason: data?.gateway_response || "Declined", signedByStore });
                return NextResponse.json({ ok: true, type: "CHARGE_FAILED" });
              }
              const order = await prisma.customerOrder.findFirst({
                where: {
                  ...ownedBySigner,
                  OR: [
                    { trackingNumber: reference },
                    { transactionReference: reference },
                    ...(data?.metadata?.orderId && isMongoId(data.metadata.orderId)
                      ? [{ id: data.metadata.orderId }]
                      : []),
                  ],
                },
              });

              if (order && signedByStore && !(await storeMaySettle(order, String(data?.id || `PSTK-FAIL-${reference}`)))) return refuseStore();

              if (order && order.paymentStatus !== PaymentStatus.COMPLETED && order.status !== "PAID") {
                await syncAuthoritativePayment({
                  orderId: order.id,
                  transactionId: String(data?.id || `PSTK-FAIL-${reference}`),
                  providerTransactionId: String(data?.id || reference),
                  internalReference: reference,
                  amount: Number(data?.amount || 0) / 100,
                  currency: data?.currency || "KES",
                  provider: PaymentMethodType.PAYSTACK,
                  channel: order.channel || OrderChannel.WEBSITE,
                  status: PaymentStatus.FAILED,
                  companyId: order.companyId,
                  metadata: paymentRecordOf(data, signedByStore),
                });

                await prisma.customerOrder.update({
                  where: { id: order.id },
                  data: {
                    paymentStatus: PaymentStatus.FAILED,
                    deliveryStatus: "Payment Incomplete / Failed",
                    notes: `${order.notes || ""} [Paystack Charge Failed: ${data?.gateway_response || "Declined"}]`.trim(),
                  },
                });
                console.log(`⚠️ [PAYSTACK_WEBHOOK] Order ${order.trackingNumber || order.id} marked as FAILED (Paystack charge failed).`);
              } else if (!order) {
                await reconcileEventTicketPayment({
                  references: [reference, data?.metadata?.orderId, data?.metadata?.trackingNumber],
                  transactionId: String(data?.id || reference),
                  paymentMethod: "paystack",
                  status: "FAILED",
                  companyId: signedByStore,
                });
              }
              return NextResponse.json({ ok: true, type: "CHARGE_FAILED" });
            } else if (event.event === "refund.processed") {
              const data = event.data;
              const reference = String(data?.transaction_reference || data?.reference || "");
              const refundId = String(data?.refund_reference || data?.id || `${reference}-${data?.amount}`);
              if (reference) {
                const order = await prisma.customerOrder.findFirst({
                  where: {
                    ...ownedBySigner,
                    OR: [
                      { trackingNumber: reference },
                      { transactionReference: reference },
                      // A confirmed charge replaces the order's reference; its payment record keeps it.
                      { Payment: { some: { internalReference: reference } } },
                    ],
                  },
                });
                if (order) {
                  if (signedByStore && !(await storeMaySettle(order, `PSTK-REFUND-${refundId}`))) return refuseStore();
                  const { isFullRefund } = await syncAuthoritativePayment({
                    orderId: order.id,
                    // Unique per refund, so partial refunds of one charge are counted separately.
                    transactionId: `PSTK-REFUND-${refundId}`,
                    providerTransactionId: refundId,
                    internalReference: reference,
                    amount: Number(data?.amount || 0) / 100,
                    currency: data?.currency || "KES",
                    provider: PaymentMethodType.PAYSTACK,
                    channel: order.channel || OrderChannel.WEBSITE,
                    status: PaymentStatus.REFUNDED,
                    companyId: order.companyId,
                    metadata: paymentRecordOf(data, signedByStore),
                  });
                  console.log(`✅ [PAYSTACK_WEBHOOK] Order ${order.id} ${isFullRefund ? "fully refunded & entitlements revoked" : "partially refunded"}.`);
                } else {
                  const tickets = await reconcileEventTicketRefund({
                    references: [reference],
                    amount: Number(data?.amount || 0) / 100,
                    refundId,
                    companyId: signedByStore,
                  });
                  const content = tickets.matched
                    ? null
                    : await reconcileContentRefund({ reference, amount: Number(data?.amount || 0) / 100, refundId, signedByStore });
                  const trip = tickets.matched || content?.matched
                    ? null
                    : await reconcileTravelRefund({ reference, amount: Number(data?.amount || 0) / 100, refundId, signedByStore });
                  const gym = tickets.matched || content?.matched || trip?.matched
                    ? null
                    : await reconcileFitnessRefund({ reference, amount: Number(data?.amount || 0) / 100, refundId, signedByStore });
                  const rent = tickets.matched || content?.matched || trip?.matched || gym?.matched
                    ? null
                    : await reconcilePropertyRefund({ reference, amount: Number(data?.amount || 0) / 100, refundId, signedByStore });
                  if (!tickets.matched && !content?.matched && !trip?.matched && !gym?.matched && !rent?.matched) console.warn(`⚠️ [PAYSTACK_WEBHOOK] No order found for refunded reference: ${reference}`);
                }
              }
              return NextResponse.json({ ok: true, type: "REFUND_PROCESSED" });
            }

            return NextResponse.json({ ok: true });
          } catch (err: any) {
            Sentry.captureException(err);
            console.error("[PAYSTACK_WEBHOOK_ERROR]", err);
            return NextResponse.json({ ok: false, error: "Webhook processing failed" }, { status: 500 });
          }
        }
