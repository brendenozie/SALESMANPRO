"use strict";
/**
 * lib/payments/syncPayment.ts
 *
 * Authoritative Payment Synchronizer.
 * Idempotently creates or updates unified Payment records and synchronizes
 * CustomerOrder state across all gateways (M-Pesa, Paystack, Stripe, PayPal, Ghuba, Cash/POS).
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncAuthoritativePayment = syncAuthoritativePayment;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const client_1 = require("@prisma/client");
const attribution_1 = require("./attribution");
const ledgerService_1 = require("./ledgerService");
const notificationService_1 = require("@/lib/notifications/notificationService");
const aggregationService_1 = require("@/lib/analytics/aggregationService");
const types_1 = require("@/lib/analytics/types");
const unified_access_service_1 = require("@/lib/digital-products/unified-access-service");
async function syncAuthoritativePayment(input) {
    const { orderId, transactionId, providerTransactionId, internalReference, amount, currency = "KES", provider, channel, status, userId, companyId, metadata, paidAt, settlementStatus = "UNSETTLED", } = input;
    // 1. Fetch the authoritative CustomerOrder with all relations for attribution
    const order = await prismadb_1.default.customerOrder.findUnique({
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
    const financialSummary = (0, attribution_1.attributeOrderFinancials)(order);
    const targetCompanyId = companyId ||
        order.companyId ||
        Object.keys(financialSummary.attributions)[0] ||
        null;
    const gross = (0, attribution_1.roundCurrency)(amount ?? Number(order.totalFinalPrice ?? order.totalPrice ?? 0));
    let fee = input.feeAmount;
    if (typeof fee !== "number") {
        fee = financialSummary.totalPlatformFees;
    }
    fee = (0, attribution_1.roundCurrency)(fee);
    let net = input.netAmount;
    if (typeof net !== "number") {
        net = (0, attribution_1.roundCurrency)(gross - fee);
    }
    net = (0, attribution_1.roundCurrency)(net);
    // 3. Normalize Enums
    let normProvider = client_1.PaymentMethodType.MPESA;
    const pUpper = String(provider).toUpperCase();
    if (pUpper.includes("PAYSTACK"))
        normProvider = client_1.PaymentMethodType.PAYSTACK;
    else if (pUpper.includes("STRIPE"))
        normProvider = client_1.PaymentMethodType.STRIPE;
    else if (pUpper.includes("PAYPAL"))
        normProvider = client_1.PaymentMethodType.PAYPAL;
    else if (pUpper.includes("GHUBA"))
        normProvider = client_1.PaymentMethodType.GHUBA;
    else if (pUpper.includes("CASH"))
        normProvider = client_1.PaymentMethodType.CASH;
    else if (pUpper.includes("COD"))
        normProvider = client_1.PaymentMethodType.COD;
    else if (pUpper.includes("PICKUP"))
        normProvider = client_1.PaymentMethodType.PICKUP;
    else if (pUpper.includes("CARD"))
        normProvider = client_1.PaymentMethodType.CARD;
    let normChannel = client_1.OrderChannel.WEBSITE;
    const cUpper = String(channel || order.channel || "WEBSITE").toUpperCase();
    const isGhubaOrder = cUpper.includes("GHUBA") ||
        String(order.orderSource || "").toUpperCase() === "GHUBA" ||
        (order.items || []).some((i) => !!i.marketplaceListingId);
    if (cUpper.includes("GHUBA"))
        normChannel = client_1.OrderChannel.GHUBA;
    else if (cUpper.includes("WHATSAPP"))
        normChannel = client_1.OrderChannel.WHATSAPP;
    else if (cUpper.includes("POS"))
        normChannel = client_1.OrderChannel.POS;
    else if (cUpper.includes("MOBILE"))
        normChannel = client_1.OrderChannel.MOBILE;
    else if (cUpper.includes("API"))
        normChannel = client_1.OrderChannel.API;
    else if (cUpper.includes("AI"))
        normChannel = client_1.OrderChannel.AI;
    else if (isGhubaOrder)
        normChannel = client_1.OrderChannel.GHUBA;
    const normStatus = status.toUpperCase();
    const resolvedPaidAt = normStatus === client_1.PaymentStatus.COMPLETED
        ? paidAt || new Date()
        : null;
    // 4. Atomic Database Upsert within Transaction
    const result = await prismadb_1.default.$transaction(async (tx) => {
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
            settlementStatus: normStatus === client_1.PaymentStatus.COMPLETED ? settlementStatus : "UNSETTLED",
            transactionId: transactionId || `TX-${order.trackingNumber || order.id}`,
            providerTransactionId: providerTransactionId || transactionId,
            internalReference: internalReference || order.trackingNumber || order.id,
            metadata: metadata ? metadata : undefined,
            paidAt: resolvedPaidAt,
        };
        if (existingPayment) {
            paymentRecord = await tx.payment.update({
                where: { id: existingPayment.id },
                data: paymentData,
            });
        }
        else {
            paymentRecord = await tx.payment.create({
                data: paymentData,
            });
        }
        // 5. Authoritatively update CustomerOrder status
        const orderUpdateData = {
            paymentStatus: normStatus,
            paymentMethod: normProvider,
            transactionId: paymentRecord.transactionId,
            transactionReference: providerTransactionId || internalReference || transactionId,
        };
        if (normStatus === client_1.PaymentStatus.COMPLETED) {
            orderUpdateData.status = "PAID";
            orderUpdateData.transactionDate = resolvedPaidAt || new Date();
            orderUpdateData.deliveryStatus = "Payment Confirmed";
        }
        else if (normStatus === client_1.PaymentStatus.CANCELLED) {
            // Do not mark PAID. Keep order open for retry/recovery.
            if (order.status !== "PAID" && order.status !== "COMPLETED") {
                orderUpdateData.deliveryStatus = "Payment Cancelled - Awaiting Retry";
            }
        }
        else if (normStatus === client_1.PaymentStatus.FAILED) {
            if (order.status !== "PAID" && order.status !== "COMPLETED") {
                orderUpdateData.deliveryStatus = "Payment Incomplete / Failed";
            }
        }
        else if (normStatus === client_1.PaymentStatus.PENDING || normStatus === client_1.PaymentStatus.PROCESSING || normStatus === client_1.PaymentStatus.INITIATED) {
            if (order.status !== "PAID" && order.status !== "COMPLETED") {
                orderUpdateData.deliveryStatus = "Awaiting Payment Confirmation";
            }
        }
        await tx.customerOrder.update({
            where: { id: order.id },
            data: orderUpdateData,
        });
        if (normStatus === client_1.PaymentStatus.COMPLETED) {
            await tx.serviceBooking.updateMany({
                where: { orderId: order.id, status: "AWAITING_DEPOSIT" },
                data: {
                    depositPaid: true,
                    paymentStatus: client_1.PaymentStatus.COMPLETED,
                    status: "CONFIRMED",
                },
            });
            await tx.serviceBooking.updateMany({
                where: { orderId: order.id, status: { not: "AWAITING_DEPOSIT" } },
                data: {
                    depositPaid: true,
                    paymentStatus: client_1.PaymentStatus.COMPLETED,
                },
            });
            await (0, ledgerService_1.creditStoreSettlementOnPaymentSuccess)(tx, {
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
    if (normStatus === client_1.PaymentStatus.COMPLETED && targetCompanyId) {
        const paymentId = result.payment?.transactionId || transactionId;
        notificationService_1.NotificationService.publishEvent({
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
        const isGhubaOrder = String(order.channel || "").toUpperCase() === "GHUBA" ||
            String(order.orderSource || "").toUpperCase() === "GHUBA" ||
            (order.items || []).some((i) => !!i.marketplaceListingId);
        if (isGhubaOrder) {
            Promise.resolve().then(() => __importStar(require("@/lib/orders/ghubaOrderNotificationService"))).then(({ GhubaOrderNotificationService }) => {
                GhubaOrderNotificationService.notifyStoresOnVerifiedPayment(order.id);
            })
                .catch((err) => {
                console.warn("[syncPayment] Ghuba store notification error:", err?.message || err);
            });
        }
        // Phase 6B: Unified access fulfillment (Digital Downloads + Courses + Fitness Memberships/Programs)
        try {
            const customerEmail = order.customerEmail ||
                order.email ||
                metadata?.email ||
                metadata?.customerEmail ||
                "";
            (0, unified_access_service_1.fulfillOrderAccessEntitlements)({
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
            Promise.resolve().then(() => __importStar(require("@/lib/benefits/reservationService"))).then(({ commitBenefitReservation }) => commitBenefitReservation({
                reservationId: metadata?.benefitReservationId || null,
                orderId: order.id,
                actorUserId: userId || null,
            }))
                .catch((benErr) => {
                console.warn("[syncPayment] Benefit reservation commit warning:", benErr?.message || benErr);
            });
            // Unified Package Engine: activate CustomerPackage & PackageEntitlements idempotently
            Promise.resolve().then(() => __importStar(require("@/lib/packages/packageFulfilment"))).then(({ activateCustomerPackagesForOrder }) => activateCustomerPackagesForOrder(order.id, targetCompanyId))
                .catch((pkgErr) => {
                console.warn("[syncPayment] Package activation warning:", pkgErr?.message || pkgErr);
            });
        }
        catch (entErr) {
            console.warn("[syncPayment] Failed to trigger unified access entitlements:", entErr?.message || entErr);
        }
        // Authoritative Server-Side Product Purchase Telemetry Attribution
        try {
            const orderItems = order.items || [];
            const paymentId = result.payment?.transactionId || transactionId;
            const orderChannel = order.channel === "POS" ? types_1.InteractionChannel.POS
                : order.channel === "WHATSAPP" ? types_1.InteractionChannel.WHATSAPP
                    : order.channel === "MOBILE" ? types_1.InteractionChannel.REELS
                        : types_1.InteractionChannel.STORE;
            const events = orderItems.map((item) => ({
                eventType: types_1.InteractionEventType.ORDER_PAID,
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
                (0, aggregationService_1.processTelemetryBatch)(events).catch((telErr) => {
                    console.warn("[syncPayment] Purchase telemetry aggregation error:", telErr?.message || telErr);
                });
            }
        }
        catch (telErr) {
            console.warn("[syncPayment] Failed to construct purchase telemetry:", telErr?.message || telErr);
        }
    }
    // Phase 6B: Revoke digital downloads, course enrollments & fitness entitlements if payment is refunded
    if (normStatus === client_1.PaymentStatus.REFUNDED && targetCompanyId) {
        (0, unified_access_service_1.revokeOrderAccessEntitlements)(targetCompanyId, order.id, "PAYMENT_REFUNDED").catch((revErr) => {
            console.warn("[syncPayment] Unified access revocation warning:", revErr?.message || revErr);
        });
        // Unified Benefits Ecosystem: reverse sponsor funding, coupon counts, and BenefitEntitlements
        Promise.resolve().then(() => __importStar(require("@/lib/benefits/entitlementService"))).then(({ revokeOrRefundEntitlement }) => revokeOrRefundEntitlement({
            orderId: order.id,
            mode: "REFUNDED",
            reason: "PAYMENT_REFUNDED",
            actorUserId: userId || null,
        }))
            .catch((benRevErr) => {
            console.warn("[syncPayment] Benefit entitlement refund reversal warning:", benRevErr?.message || benRevErr);
        });
        // Unified Package Engine: revoke/refund CustomerPackages and unused PackageEntitlements
        Promise.resolve().then(() => __importStar(require("@/lib/packages/packageFulfilment"))).then(({ revokeCustomerPackagesForOrder }) => revokeCustomerPackagesForOrder(order.id, {
            reason: "PAYMENT_REFUNDED",
            actorUserId: userId || undefined,
            isRefund: true,
        }))
            .catch((pkgRevErr) => {
            console.warn("[syncPayment] Package refund revocation warning:", pkgRevErr?.message || pkgRevErr);
        });
    }
    return result;
}
