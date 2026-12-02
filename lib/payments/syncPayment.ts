/**
 * lib/payments/syncPayment.ts
 *
 * Authoritative Payment Synchronizer.
 * Idempotently creates or updates unified Payment records and synchronizes
 * CustomerOrder state across all gateways (M-Pesa, Paystack, Stripe, PayPal, Ghuba, Cash/POS).
 */

import prisma from "@/server/db/prismadb";
import { PaymentMethodType, PaymentStatus, OrderChannel } from "@prisma/client";
import { attributeOrderFinancials, roundCurrency } from "./attribution";
import { creditStoreSettlementOnPaymentSuccess } from "./ledgerService";
import { NotificationService } from "@/lib/notifications/notificationService";
import { processTelemetryBatch } from "@/lib/analytics/aggregationService";
import { InteractionEventType, InteractionChannel, TelemetryEventPayload } from "@/lib/analytics/types";
import {
  fulfillOrderAccessEntitlements,
  revokeOrderAccessEntitlements,
} from "@/lib/digital-products/unified-access-service";

export interface SyncPaymentInput {
  orderId: string;
  transactionId: string; // Authoritative gateway transaction ID or unique ref
  providerTransactionId?: string;
  internalReference?: string;
  amount?: number; // Gross amount paid
  feeAmount?: number;
  netAmount?: number;
  currency?: string;
  provider: PaymentMethodType | string;
  channel?: OrderChannel | string;
  status: PaymentStatus | "COMPLETED" | "FAILED" | "PENDING" | "INITIATED" | "REFUNDED";
  userId?: string | null;
  companyId?: string | null;
  metadata?: Record<string, any>;
  paidAt?: Date | null;
  settlementStatus?: "UNSETTLED" | "PENDING" | "SETTLED" | "NOT_APPLICABLE";
}

export async function syncAuthoritativePayment(input: SyncPaymentInput) {
  const {
    orderId,
    transactionId,
    providerTransactionId,
    internalReference,
    amount,
    currency = "KES",
    provider,
    channel,
    status,
    userId,
    companyId,
    metadata,
    paidAt,
    settlementStatus = "UNSETTLED",
  } = input;

  // 1. Fetch the authoritative CustomerOrder with all relations for attribution
  const order = await prisma.customerOrder.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          marketplaceListing: {
            include: {
              CommissionRate: true,
            },
          },
          product: true,
          Return: true,
        },
      },
      Company: true,
    },
  });

  if (!order) {
    throw new Error(`CustomerOrder not found for orderId: ${orderId}`);
  }

  // 2. Derive store attribution and financial breakdown
  const financialSummary = attributeOrderFinancials(order as any);
  const targetCompanyId =
    companyId ||
    order.companyId ||
    Object.keys(financialSummary.attributions)[0] ||
    null;

  const gross = roundCurrency(
    amount ?? Number(order.totalFinalPrice ?? order.totalPrice ?? 0)
  );

  let fee = input.feeAmount;
  if (typeof fee !== "number") {
    fee = financialSummary.totalPlatformFees;
  }
  fee = roundCurrency(fee);

  let net = input.netAmount;
  if (typeof net !== "number") {
    net = roundCurrency(gross - fee);
  }
  net = roundCurrency(net);

  // 3. Normalize Enums
  let normProvider: PaymentMethodType = PaymentMethodType.MPESA;
  const pUpper = String(provider).toUpperCase();
  if (pUpper.includes("PAYSTACK")) normProvider = PaymentMethodType.PAYSTACK;
  else if (pUpper.includes("STRIPE")) normProvider = PaymentMethodType.STRIPE;
  else if (pUpper.includes("PAYPAL")) normProvider = PaymentMethodType.PAYPAL;
  else if (pUpper.includes("GHUBA")) normProvider = PaymentMethodType.GHUBA;
  else if (pUpper.includes("CASH")) normProvider = PaymentMethodType.CASH;
  else if (pUpper.includes("COD")) normProvider = PaymentMethodType.COD;
  else if (pUpper.includes("PICKUP")) normProvider = PaymentMethodType.PICKUP;
  else if (pUpper.includes("CARD")) normProvider = PaymentMethodType.CARD;

  let normChannel: OrderChannel = OrderChannel.WEBSITE;
  const cUpper = String(channel || order.channel || "WEBSITE").toUpperCase();
  const isGhubaOrder =
    cUpper.includes("GHUBA") ||
    String(order.orderSource || "").toUpperCase() === "GHUBA" ||
    (order.items || []).some((i: any) => !!i.marketplaceListingId);
  if (cUpper.includes("GHUBA")) normChannel = OrderChannel.GHUBA;
  else if (cUpper.includes("WHATSAPP")) normChannel = OrderChannel.WHATSAPP;
  else if (cUpper.includes("POS")) normChannel = OrderChannel.POS;
  else if (cUpper.includes("MOBILE")) normChannel = OrderChannel.MOBILE;
  else if (cUpper.includes("API")) normChannel = OrderChannel.API;
  else if (cUpper.includes("AI")) normChannel = OrderChannel.AI;
  else if (isGhubaOrder) normChannel = OrderChannel.GHUBA;

  const normStatus = status.toUpperCase() as PaymentStatus;
  const resolvedPaidAt =
    normStatus === PaymentStatus.COMPLETED
      ? paidAt || new Date()
      : null;

  // 4. Atomic Database Upsert within Transaction
  const result = await prisma.$transaction(async (tx) => {
    // Check for existing Payment with this transactionId or for this order
    const existingPayment = await tx.payment.findFirst({
      where: {
        OR: [
          { transactionId },
          { orderId: order.id, status: normStatus },
        ],
      },
    });

    let paymentRecord;
    const paymentData = {
      orderId: order.id,
      userId: userId || order.consumerId || null,
      companyId: targetCompanyId,
      channel: normChannel,
      provider: normProvider,
      currency,
      amount: gross,
      grossAmount: gross,
      feeAmount: fee,
      netAmount: net,
      status: normStatus,
      settlementStatus:
        normStatus === PaymentStatus.COMPLETED ? settlementStatus : "UNSETTLED",
      transactionId: transactionId || `TX-${order.trackingNumber || order.id}`,
      providerTransactionId: providerTransactionId || transactionId,
      internalReference: internalReference || order.trackingNumber || order.id,
      metadata: metadata ? (metadata as any) : undefined,
      paidAt: resolvedPaidAt,
    };

    if (existingPayment) {
      paymentRecord = await tx.payment.update({
        where: { id: existingPayment.id },
        data: paymentData,
      });
    } else {
      paymentRecord = await tx.payment.create({
        data: paymentData,
      });
    }

    // 5. Authoritatively update CustomerOrder status
    const orderUpdateData: any = {
      paymentStatus: normStatus,
      paymentMethod: normProvider,
      transactionId: paymentRecord.transactionId,
      transactionReference: providerTransactionId || internalReference || transactionId,
    };

    if (normStatus === PaymentStatus.COMPLETED) {
      orderUpdateData.status = "PAID";
      orderUpdateData.transactionDate = resolvedPaidAt || new Date();
      orderUpdateData.deliveryStatus = "Payment Confirmed";
    } else if (normStatus === PaymentStatus.CANCELLED) {
      // Do not mark PAID. Keep order open for retry/recovery.
      if (order.status !== "PAID" && order.status !== "COMPLETED") {
        orderUpdateData.deliveryStatus = "Payment Cancelled - Awaiting Retry";
      }
    } else if (normStatus === PaymentStatus.FAILED) {
      if (order.status !== "PAID" && order.status !== "COMPLETED") {
        orderUpdateData.deliveryStatus = "Payment Incomplete / Failed";
      }
    } else if (normStatus === PaymentStatus.PENDING || normStatus === PaymentStatus.PROCESSING || normStatus === PaymentStatus.INITIATED) {
      if (order.status !== "PAID" && order.status !== "COMPLETED") {
        orderUpdateData.deliveryStatus = "Awaiting Payment Confirmation";
      }
    }

    await tx.customerOrder.update({
      where: { id: order.id },
      data: orderUpdateData,
    });

    if (normStatus === PaymentStatus.COMPLETED) {
      await tx.serviceBooking.updateMany({
        where: { orderId: order.id, status: "AWAITING_DEPOSIT" },
        data: {
          depositPaid: true,
          paymentStatus: PaymentStatus.COMPLETED,
          status: "CONFIRMED",
        },
      });
      await tx.serviceBooking.updateMany({
        where: { orderId: order.id, status: { not: "AWAITING_DEPOSIT" } },
        data: {
          depositPaid: true,
          paymentStatus: PaymentStatus.COMPLETED,
        },
      });

      await creditStoreSettlementOnPaymentSuccess(tx, {
        payment: {
          id: paymentRecord.id,
          transactionId: paymentRecord.transactionId,
          currency: paymentRecord.currency,
          grossAmount: paymentRecord.grossAmount,
          feeAmount: paymentRecord.feeAmount,
          netAmount: paymentRecord.netAmount,
          companyId: paymentRecord.companyId,
          metadata: paymentRecord.metadata,
        },
        financialSummary,
        order,
      });
    }

    return {
      success: true,
      payment: paymentRecord,
      financialSummary,
    };
  });

  // Emit real-time payment notification across Web, Android, and Desktop
  if (normStatus === PaymentStatus.COMPLETED && targetCompanyId) {
    const paymentId = result.payment?.transactionId || transactionId;
    NotificationService.publishEvent({
      title: `Payment Received: ${currency} ${gross.toLocaleString()}`,
      message: `${normProvider} payment confirmed for Order #${order.trackingNumber || order.id.slice(-6)}.`,
      eventType: "PAYMENT_COMPLETED",
      severity: "INFO",
      companyId: targetCompanyId,
      actionUrl: `/admin/orders?orderId=${order.id}`,
      resourceType: "payment",
      resourceId: paymentId,
      recipientPolicy: {
        type: "STORE_STAFF",
      },
      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      idempotencyKey: `pay_${paymentId}_completed`,
    }).catch((notifErr) => {
      console.warn("[syncPayment] Notification dispatch error:", notifErr?.message || notifErr);
    });

    // Authoritative Ghuba Marketplace Store Owner Order Notifications
    const isGhubaOrder =
      String(order.channel || "").toUpperCase() === "GHUBA" ||
      String(order.orderSource || "").toUpperCase() === "GHUBA" ||
      (order.items || []).some((i: any) => !!i.marketplaceListingId);

    if (isGhubaOrder) {
      import("@/lib/orders/ghubaOrderNotificationService")
        .then(({ GhubaOrderNotificationService }) => {
          GhubaOrderNotificationService.notifyStoresOnVerifiedPayment(order.id);
        })
        .catch((err) => {
          console.warn("[syncPayment] Ghuba store notification error:", err?.message || err);
        });
    }

    // Phase 6B: Unified access fulfillment (Digital Downloads + Courses + Fitness Memberships/Programs)
    try {
      const customerEmail =
        (order as any).customerEmail ||
        (order as any).email ||
        metadata?.email ||
        metadata?.customerEmail ||
        "";
      fulfillOrderAccessEntitlements({
        companyId: targetCompanyId,
        order,
        customerEmail: String(customerEmail),
        customerUserId: userId || order.consumerId || null,
        metadata: metadata || null,
        grantSource: "PURCHASE",
      }).catch((entErr) => {
        console.warn("[syncPayment] Unified access entitlement issuance warning:", entErr?.message || entErr);
      });

      // Unified Benefits Ecosystem: commit reserved grants/coupons and activate BenefitEntitlement
      import("@/lib/benefits/reservationService")
        .then(({ commitBenefitReservation }) =>
          commitBenefitReservation({
            reservationId: (metadata as any)?.benefitReservationId || null,
            orderId: order.id,
            actorUserId: userId || null,
          })
        )
        .catch((benErr) => {
          console.warn("[syncPayment] Benefit reservation commit warning:", benErr?.message || benErr);
        });

      // Unified Package Engine: activate CustomerPackage & PackageEntitlements idempotently
      import("@/lib/packages/packageFulfilment")
        .then(({ activateCustomerPackagesForOrder }) =>
          activateCustomerPackagesForOrder(order.id, targetCompanyId)
        )
        .catch((pkgErr) => {
          console.warn("[syncPayment] Package activation warning:", pkgErr?.message || pkgErr);
        });
    } catch (entErr: any) {
      console.warn("[syncPayment] Failed to trigger unified access entitlements:", entErr?.message || entErr);
    }

    // Authoritative Server-Side Product Purchase Telemetry Attribution
    try {
      const orderItems = order.items || [];
      const paymentId = result.payment?.transactionId || transactionId;
      const orderChannel: InteractionChannel =
        order.channel === "POS" ? InteractionChannel.POS
          : order.channel === "WHATSAPP" ? InteractionChannel.WHATSAPP
            : order.channel === "MOBILE" ? InteractionChannel.REELS
              : InteractionChannel.STORE;

      const events: TelemetryEventPayload[] = orderItems.map((item) => ({
        eventType: InteractionEventType.ORDER_PAID,
        marketplaceListingId: item.marketplaceListingId || undefined,
        productId: item.productId || undefined,
        companyId: targetCompanyId,
        orderId: order.id,
        channel: orderChannel,
        consumerId: order.consumerId || undefined,
        metadata: {
          orderTotal: item.totalPrice ?? (item.price * item.quantity),
          price: item.price,
          quantity: item.quantity,
          transactionId: paymentId,
          orderTrackingNumber: order.trackingNumber,
        },
        dedupeKey: `ORDER_PAID_${order.id}_${item.id}`,
        timestamp: Date.now(),
      }));

      if (events.length > 0) {
        processTelemetryBatch(events).catch((telErr) => {
          console.warn("[syncPayment] Purchase telemetry aggregation error:", telErr?.message || telErr);
        });
      }
    } catch (telErr: any) {
      console.warn("[syncPayment] Failed to construct purchase telemetry:", telErr?.message || telErr);
    }
  }

  // Phase 6B: Revoke digital downloads, course enrollments & fitness entitlements if payment is refunded
  if (normStatus === PaymentStatus.REFUNDED && targetCompanyId) {
    revokeOrderAccessEntitlements(targetCompanyId, order.id, "PAYMENT_REFUNDED").catch((revErr) => {
      console.warn("[syncPayment] Unified access revocation warning:", revErr?.message || revErr);
    });

    // Unified Benefits Ecosystem: reverse sponsor funding, coupon counts, and BenefitEntitlements
    import("@/lib/benefits/entitlementService")
      .then(({ revokeOrRefundEntitlement }) =>
        revokeOrRefundEntitlement({
          orderId: order.id,
          mode: "REFUNDED",
          reason: "PAYMENT_REFUNDED",
          actorUserId: userId || null,
        })
      )
      .catch((benRevErr) => {
        console.warn("[syncPayment] Benefit entitlement refund reversal warning:", benRevErr?.message || benRevErr);
      });

    // Unified Package Engine: revoke/refund CustomerPackages and unused PackageEntitlements
    import("@/lib/packages/packageFulfilment")
      .then(({ revokeCustomerPackagesForOrder }) =>
        revokeCustomerPackagesForOrder(order.id, {
          reason: "PAYMENT_REFUNDED",
          actorUserId: userId || undefined,
          isRefund: true,
        })
      )
      .catch((pkgRevErr) => {
        console.warn("[syncPayment] Package refund revocation warning:", pkgRevErr?.message || pkgRevErr);
      });
  }

  return result;
}
