"use strict";
/**
 * lib/orders/ghubaCoordinationService.ts
 *
 * Core Domain Service for Ghuba Marketplace:
 * 1. Store Order Lifecycle (Confirmation, Acceptance, Preparation, Dispatch, Completion)
 * 2. Dual Fulfilment Models (Store-managed vs. Ghuba-managed)
 * 3. Bidirectional Admin <-> Store Direct Messaging
 * 4. Escrow & Order-Level Financial Settlement State Machine
 * 5. Immutable Audit Trail & Order Activity Timeline
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGhubaOrderMessages = exports.sendGhubaOrderMessage = exports.approveAndSettleOrder = exports.requestOrderSettlement = exports.confirmOrderDelivery = exports.dispatchStoreManagedDelivery = exports.recordHandoverToGhubaRider = exports.markReadyForCollection = exports.setFulfillmentResponsibility = exports.declineStoreOrder = exports.acceptStoreOrder = exports.confirmProductAvailability = exports.recomputeParentOrderState = exports.getGhubaOrderPackages = exports.deriveFulfillmentStage = exports.appendOrderAudit = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const client_1 = require("@prisma/client");
const attribution_1 = require("@/lib/payments/attribution");
const notificationService_1 = require("@/lib/notifications/notificationService");
const ledgerService_1 = require("@/lib/payments/ledgerService");
const crypto_1 = __importDefault(require("crypto"));
/* -------------------------------------------------------------------------- */
/* AUDIT TIMELINE HELPER                                                      */
/* -------------------------------------------------------------------------- */
async function appendOrderAudit(orderId, entry) {
    const auditRecord = {
        id: `AUD-${Date.now()}-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`,
        timestamp: entry.timestamp || new Date().toISOString(),
        actor: entry.actor,
        action: entry.action,
        previousState: entry.previousState ?? null,
        newState: entry.newState,
        description: entry.description,
        reference: entry.reference ?? null,
        metadata: entry.metadata ?? undefined,
    };
    const order = await prismadb_1.default.customerOrder.findUnique({
        where: { id: orderId },
        select: { orderAudits: true },
    });
    const existingAudits = Array.isArray(order?.orderAudits) ? order.orderAudits : [];
    const updatedAudits = [...existingAudits, auditRecord];
    await prismadb_1.default.customerOrder.update({
        where: { id: orderId },
        data: { orderAudits: updatedAudits },
    });
    return auditRecord;
}
exports.appendOrderAudit = appendOrderAudit;
/* -------------------------------------------------------------------------- */
/* ORDER DATA RESOLUTION & TENANT FILTERING                                   */
/* -------------------------------------------------------------------------- */
function deriveFulfillmentStage(order, itemSummary) {
    const storeStatus = (itemSummary?.storeConfirmationStatus || order.storeConfirmationStatus || "PENDING").toUpperCase();
    const fulfillmentStatus = (itemSummary?.fulfillmentStatus || order.deliveryStatus || "").toUpperCase();
    const orderStatus = String(order.status || "").toUpperCase();
    const settlementStatus = String(itemSummary?.settlementStatus || order.settlementEligibilityStatus || "PENDING_FULFILLMENT").toUpperCase();
    if (storeStatus === "DECLINED")
        return "DECLINED";
    if (storeStatus === "UNAVAILABLE")
        return "UNAVAILABLE";
    if (orderStatus === "CANCELLED")
        return "CANCELLED";
    if (orderStatus === "DISPUTED")
        return "DISPUTED";
    if (orderStatus === "REFUNDED")
        return "REFUNDED";
    if (settlementStatus === "SETTLED")
        return "SETTLED";
    if (settlementStatus === "PROCESSING")
        return "SETTLEMENT_PROCESSING";
    if (settlementStatus === "REQUESTED")
        return "SETTLEMENT_REQUESTED";
    if (fulfillmentStatus.includes("DELIVERED") || fulfillmentStatus.includes("COMPLETED") || orderStatus === "COMPLETED") {
        return "COMPLETED";
    }
    if (fulfillmentStatus.includes("OUT_FOR_DELIVERY") ||
        fulfillmentStatus.includes("DISPATCHED") ||
        orderStatus === "SHIPPED" ||
        orderStatus === "OUT_FOR_DELIVERY") {
        return "DISPATCHED";
    }
    if (fulfillmentStatus.includes("READY") || orderStatus === "READY_FOR_PICKUP") {
        return "READY_FOR_DISPATCH";
    }
    if (fulfillmentStatus.includes("PREPARING") ||
        fulfillmentStatus.includes("SOURCING") ||
        storeStatus === "ACCEPTED" ||
        storeStatus === "AWAITING_SOURCING") {
        return "PREPARING";
    }
    if (storeStatus === "CONFIRMED_AVAILABLE") {
        return "ACCEPTED";
    }
    if (order.paymentStatus === "COMPLETED" || order.paymentOption === "cod" || order.paymentOption === "pickupatshop") {
        return "AWAITING_STORE_CONFIRMATION";
    }
    return "NEW_ORDER";
}
exports.deriveFulfillmentStage = deriveFulfillmentStage;
async function getGhubaOrderPackages(options) {
    const { companyId, stage, orderId, search, limit = 50, skip = 0 } = options;
    const isValidObjectId = (id) => /^[0-9a-fA-F]{24}$/.test(id);
    let whereClause = {};
    if (orderId) {
        const isOid = isValidObjectId(orderId);
        whereClause = {
            OR: [
                isOid ? { id: orderId } : undefined,
                { trackingNumber: { equals: orderId, mode: "insensitive" } },
                { transactionReference: { equals: orderId, mode: "insensitive" } },
                { transactionId: { equals: orderId, mode: "insensitive" } },
                { externalReference: { equals: orderId, mode: "insensitive" } },
            ].filter(Boolean),
        };
    }
    else {
        whereClause = {
            OR: [
                { items: { some: { marketplaceListingId: { not: null } } } },
                { items: { some: { marketplaceListing: { isNot: null } } } },
                { companyId: { not: null } },
            ],
        };
    }
    if (companyId) {
        whereClause.AND = [
            {
                OR: [
                    { companyId },
                    { items: { some: { marketplaceListing: { companyId } } } },
                    { items: { some: { product: { companyId } } } },
                ],
            },
        ];
    }
    if (search) {
        whereClause.AND = [
            ...(whereClause.AND || []),
            {
                OR: [
                    { trackingNumber: { contains: search, mode: "insensitive" } },
                    { name: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { phone: { contains: search, mode: "insensitive" } },
                ],
            },
        ];
    }
    const [rawOrders, total] = await Promise.all([
        prismadb_1.default.customerOrder.findMany({
            where: whereClause,
            include: {
                items: {
                    include: {
                        marketplaceListing: {
                            include: {
                                company: { select: { id: true, name: true, contactPhone: true, contactEmail: true, slug: true } },
                                CommissionRate: true,
                            },
                        },
                        product: {
                            include: {
                                company: { select: { id: true, name: true, contactPhone: true, contactEmail: true, slug: true } },
                            },
                        },
                    },
                },
                Company: { select: { id: true, name: true, contactPhone: true, contactEmail: true, slug: true } },
            },
            orderBy: { createdAt: "desc" },
            take: limit,
            skip,
        }),
        prismadb_1.default.customerOrder.count({ where: whereClause }),
    ]);
    const packages = [];
    for (const order of rawOrders) {
        // Financial attribution
        const financials = (0, attribution_1.attributeOrderFinancials)(order);
        // Group items by store companyId
        const storeItemsMap = {};
        for (const item of order.items) {
            const itemCompanyId = item.marketplaceListing?.companyId ||
                item.product?.companyId ||
                order.companyId ||
                "UNKNOWN";
            // If tenant companyId was requested, filter out items from other stores
            if (companyId && itemCompanyId !== companyId) {
                continue;
            }
            if (!storeItemsMap[itemCompanyId]) {
                storeItemsMap[itemCompanyId] = [];
            }
            storeItemsMap[itemCompanyId].push(item);
        }
        for (const [storeId, storeItems] of Object.entries(storeItemsMap)) {
            const storeCompany = storeItems[0]?.marketplaceListing?.company ||
                storeItems[0]?.product?.company ||
                order.Company;
            const storeAttribution = financials.attributions[storeId];
            const storeGross = storeAttribution?.grossAmount ?? storeItems.reduce((acc, i) => acc + (i.totalPrice || i.price * i.quantity), 0);
            const storeCommission = storeAttribution?.feeAmount ?? (0, attribution_1.roundCurrency)(storeGross * 0.05);
            const storeNet = storeAttribution?.netAmount ?? (0, attribution_1.roundCurrency)(storeGross - storeCommission);
            const itemsSummaries = storeItems.map((item) => {
                const listing = item.marketplaceListing;
                const commRate = listing?.CommissionRate?.rate ?? 0.05;
                const itemGross = Number(item.totalPrice ?? item.price * item.quantity);
                const itemComm = (0, attribution_1.roundCurrency)(itemGross * commRate);
                return {
                    orderItemId: item.id,
                    marketplaceListingId: item.marketplaceListingId,
                    productId: item.productId,
                    productName: listing?.name || item.name || "Product",
                    productImage: Array.isArray(listing?.images) && (listing?.images).length > 0 ? String((listing?.images)[0]) : null,
                    quantity: item.quantity,
                    unitPrice: item.price,
                    totalPrice: itemGross,
                    commissionRate: commRate,
                    ghubaCommission: itemComm,
                    expectedNetSettlement: (0, attribution_1.roundCurrency)(itemGross - itemComm),
                    storeConfirmationStatus: (item.storeConfirmationStatus || order.storeConfirmationStatus || "PENDING"),
                    fulfillmentStatus: item.fulfillmentStatus || order.deliveryStatus || "PENDING",
                    settlementStatus: item.settlementStatus || order.settlementEligibilityStatus || "UNSETTLED",
                    declineReason: item.storeDeclineReason || order.storeDeclineReason || null,
                };
            });
            const overallStage = deriveFulfillmentStage(order, itemsSummaries[0]);
            if (stage && stage.toUpperCase() !== "ALL" && overallStage !== stage.toUpperCase()) {
                continue;
            }
            const shippingAddr = order.shippingAddress;
            const deliveryLocation = typeof shippingAddr === "string"
                ? shippingAddr
                : (shippingAddr?.address || shippingAddr?.city || shippingAddr?.location || order.notes || "Store Pickup / Direct Address");
            const storeConfirmation = itemsSummaries[0]?.storeConfirmationStatus || (order.storeConfirmationStatus || "PENDING");
            const storeSettlement = itemsSummaries[0]?.settlementStatus || (order.settlementEligibilityStatus || "PENDING_FULFILLMENT");
            packages.push({
                orderId: order.id,
                orderNumber: order.trackingNumber || `GH-${order.id.slice(-6).toUpperCase()}`,
                companyId: storeId,
                storeName: storeCompany?.name || "Marketplace Partner Store",
                storePhone: storeCompany?.contactPhone || null,
                storeEmail: storeCompany?.contactEmail || null,
                customerName: order.name || "Customer",
                customerPhone: order.phone || order.mpesaPhone || null,
                deliveryLocation,
                orderAmount: storeGross,
                totalGhubaCommission: storeCommission,
                expectedSettlementAmount: storeNet,
                paymentStatus: order.paymentStatus,
                paymentOption: order.paymentOption || "mpesa",
                isPaid: order.paymentStatus === "COMPLETED",
                fulfillmentResponsibility: (order.fulfillmentResponsibility || "STORE_MANAGED"),
                storeConfirmationStatus: storeConfirmation,
                overallStage,
                settlementEligibilityStatus: storeSettlement,
                estimatedPrepTime: order.estimatedPrepTime || null,
                readyForPickupAt: order.readyForPickupAt ? new Date(order.readyForPickupAt).toISOString() : null,
                items: itemsSummaries,
                createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : new Date().toISOString(),
                updatedAt: order.updatedAt ? new Date(order.updatedAt).toISOString() : new Date().toISOString(),
            });
        }
    }
    return { packages, total };
}
exports.getGhubaOrderPackages = getGhubaOrderPackages;
/* -------------------------------------------------------------------------- */
/* PARENT ORDER AGGREGATE HARMONIZATION (MULTI-VENDOR ISOLATION)              */
/* -------------------------------------------------------------------------- */
/**
 * Recomputes and harmonizes the parent CustomerOrder's aggregate statuses based on the
 * individual store fulfilment obligations / items under this order.
 * This guarantees strict multi-vendor isolation: each store controls only its own
 * items, while the parent order presents a consistent composite state to the customer and admin.
 */
async function recomputeParentOrderState(tx, orderId) {
    const items = await tx.orderItem.findMany({
        where: { orderId },
        select: {
            id: true,
            storeConfirmationStatus: true,
            fulfillmentStatus: true,
            settlementStatus: true,
        },
    });
    if (!items || items.length === 0)
        return;
    // 1. Store Confirmation Aggregate
    const confStatuses = items.map((i) => String(i.storeConfirmationStatus || "PENDING").toUpperCase());
    let parentConfStatus = "PENDING";
    if (confStatuses.every((s) => s === "ACCEPTED")) {
        parentConfStatus = "ACCEPTED";
    }
    else if (confStatuses.every((s) => s === "DECLINED" || s === "UNAVAILABLE")) {
        parentConfStatus = "DECLINED";
    }
    else if (confStatuses.some((s) => s === "DECLINED" || s === "UNAVAILABLE")) {
        parentConfStatus = "DECLINED";
    }
    else if (confStatuses.some((s) => s === "ACCEPTED" || s === "CONFIRMED_AVAILABLE")) {
        parentConfStatus = "CONFIRMED_AVAILABLE";
    }
    // 2. Fulfillment Status & Order Status Aggregate
    const fStatuses = items.map((i) => String(i.fulfillmentStatus || "PENDING").toUpperCase());
    let parentOrderStatus = client_1.OrderStatus.PROCESSING;
    let parentDeliveryStatus = "Processing";
    if (fStatuses.every((s) => s === "COMPLETED" || s === "DELIVERED")) {
        parentOrderStatus = client_1.OrderStatus.COMPLETED;
        parentDeliveryStatus = "Delivered";
    }
    else if (fStatuses.some((s) => s === "COMPLETED" || s === "DELIVERED")) {
        parentOrderStatus = client_1.OrderStatus.PROCESSING;
        parentDeliveryStatus = "Partially Delivered";
    }
    else if (fStatuses.some((s) => s === "DISPATCHED" || s === "OUT_FOR_DELIVERY" || s === "SHIPPED")) {
        parentOrderStatus = client_1.OrderStatus.OUT_FOR_DELIVERY;
        parentDeliveryStatus = "In Transit";
    }
    else if (fStatuses.some((s) => s === "READY_FOR_PICKUP")) {
        parentOrderStatus = client_1.OrderStatus.READY_FOR_PICKUP;
        parentDeliveryStatus = "Ready for Collection";
    }
    else if (fStatuses.some((s) => s === "PREPARING")) {
        parentOrderStatus = client_1.OrderStatus.PROCESSING;
        parentDeliveryStatus = "Preparing";
    }
    else if (confStatuses.every((s) => s === "DECLINED")) {
        parentOrderStatus = client_1.OrderStatus.CANCELLED;
        parentDeliveryStatus = "Declined by Merchants";
    }
    // 3. Settlement Status Aggregate
    const sStatuses = items.map((i) => String(i.settlementStatus || "UNSETTLED").toUpperCase());
    let parentSettlementStatus = "PENDING_FULFILLMENT";
    if (sStatuses.every((s) => s === "SETTLED")) {
        parentSettlementStatus = "SETTLED";
    }
    else if (sStatuses.some((s) => s === "SETTLED")) {
        parentSettlementStatus = "PROCESSING"; // Partially settled
    }
    else if (sStatuses.some((s) => s === "REQUESTED")) {
        parentSettlementStatus = "REQUESTED";
    }
    else if (sStatuses.every((s) => s === "ELIGIBLE")) {
        parentSettlementStatus = "ELIGIBLE";
    }
    await tx.customerOrder.update({
        where: { id: orderId },
        data: {
            storeConfirmationStatus: parentConfStatus,
            status: parentOrderStatus,
            deliveryStatus: parentDeliveryStatus,
            settlementEligibilityStatus: parentSettlementStatus,
        },
    });
}
exports.recomputeParentOrderState = recomputeParentOrderState;
/* -------------------------------------------------------------------------- */
/* STORE CONFIRMATION & ORDER ACCEPTANCE ACTIONS                              */
/* -------------------------------------------------------------------------- */
async function confirmProductAvailability(params) {
    const { orderId, companyId, isAvailable, estimatedPrepTime, actor } = params;
    const order = await prismadb_1.default.customerOrder.findUnique({
        where: { id: orderId },
        include: { items: { include: { marketplaceListing: true, product: true } } },
    });
    if (!order)
        throw new Error("Order not found");
    const newStatus = isAvailable ? "CONFIRMED_AVAILABLE" : "UNAVAILABLE";
    const newDeliveryStatus = isAvailable ? "Availability Confirmed" : "Product Unavailable";
    await prismadb_1.default.$transaction(async (tx) => {
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                storeConfirmationStatus: newStatus,
            },
        });
        if (estimatedPrepTime) {
            await tx.customerOrder.update({
                where: { id: orderId },
                data: { estimatedPrepTime },
            });
        }
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "AVAILABILITY_CONFIRMED",
        previousState: order.storeConfirmationStatus || "PENDING",
        newState: newStatus,
        description: isAvailable
            ? `Store confirmed product availability. Estimated prep time: ${estimatedPrepTime || "Immediate"}.`
            : `Store reported product as UNAVAILABLE.`,
    });
    // Notify Ghuba Admins
    notificationService_1.NotificationService.publishEvent({
        title: isAvailable ? `Order #${order.trackingNumber}: Product Available` : `🚨 Product Unavailable: Order #${order.trackingNumber}`,
        message: isAvailable
            ? `Store confirmed availability for Order #${order.trackingNumber || order.id.slice(-6)} (Prep: ${estimatedPrepTime || "Normal"}).`
            : `Store reported product unavailable for Order #${order.trackingNumber || order.id.slice(-6)}. Action required.`,
        eventType: isAvailable ? "STORE_AVAILABILITY_CONFIRMED" : "PRODUCT_UNAVAILABLE_ALERT",
        severity: isAvailable ? "INFO" : "WARNING",
        actionUrl: `/admin/marketplace-gh/orders?orderId=${order.id}`,
        resourceType: "order",
        resourceId: order.id,
        recipientPolicy: { type: "SUPER_ADMINS" },
        channels: ["IN_APP", "PUSH_DESKTOP"],
        idempotencyKey: `avail_${order.id}_${Date.now()}`,
    }).catch(() => null);
    return { success: true, status: newStatus };
}
exports.confirmProductAvailability = confirmProductAvailability;
async function acceptStoreOrder(params) {
    const { orderId, companyId, estimatedPrepTime, actor } = params;
    await prismadb_1.default.$transaction(async (tx) => {
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                storeConfirmationStatus: "ACCEPTED",
                fulfillmentStatus: "PREPARING",
                status: client_1.OrderStatus.PROCESSING,
            },
        });
        if (estimatedPrepTime) {
            await tx.customerOrder.update({
                where: { id: orderId },
                data: { estimatedPrepTime },
            });
        }
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "ORDER_ACCEPTED",
        previousState: "PENDING",
        newState: "ACCEPTED",
        description: `Store accepted order fulfilment. Status set to PREPARING.`,
    });
    return { success: true, status: "ACCEPTED" };
}
exports.acceptStoreOrder = acceptStoreOrder;
async function declineStoreOrder(params) {
    const { orderId, companyId, reason, actor } = params;
    if (!reason || !reason.trim()) {
        throw new Error("A clear reason for declining the order is mandatory.");
    }
    await prismadb_1.default.$transaction(async (tx) => {
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                storeConfirmationStatus: "DECLINED",
                storeDeclineReason: reason.trim(),
                fulfillmentStatus: "DECLINED",
            },
        });
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "ORDER_DECLINED",
        previousState: "PENDING",
        newState: "DECLINED",
        description: `Store declined order. Reason: ${reason}`,
    });
    // Urgent notification to Ghuba Admin
    notificationService_1.NotificationService.publishEvent({
        title: `🚨 Store Declined Order #${orderId.slice(-6)}`,
        message: `Store declined order with reason: "${reason}". Immediate administrator intervention required.`,
        eventType: "STORE_ORDER_DECLINED",
        severity: "CRITICAL",
        actionUrl: `/admin/marketplace-gh/orders?orderId=${orderId}`,
        resourceType: "order",
        resourceId: orderId,
        recipientPolicy: { type: "SUPER_ADMINS" },
        channels: ["IN_APP", "EMAIL", "PUSH_DESKTOP"],
        idempotencyKey: `decline_${orderId}_${Date.now()}`,
    }).catch(() => null);
    return { success: true, status: "DECLINED", reason };
}
exports.declineStoreOrder = declineStoreOrder;
/* -------------------------------------------------------------------------- */
/* DUAL FULFILMENT & RESPONSIBILITY TOGGLE                                     */
/* -------------------------------------------------------------------------- */
async function setFulfillmentResponsibility(params) {
    const { orderId, responsibility, actor, instructions } = params;
    await prismadb_1.default.customerOrder.update({
        where: { id: orderId },
        data: {
            fulfillmentResponsibility: responsibility,
            notes: instructions ? `[Fulfillment Note: ${instructions}]` : undefined,
        },
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "FULFILLMENT_RESPONSIBILITY_ASSIGNED",
        newState: responsibility,
        description: `Fulfillment responsibility assigned to ${responsibility === "GHUBA_MANAGED" ? "Ghuba Marketplace" : "Product Store"}. ${instructions || ""}`,
    });
    return { success: true, responsibility };
}
exports.setFulfillmentResponsibility = setFulfillmentResponsibility;
async function markReadyForCollection(params) {
    const { orderId, companyId, notes, actor } = params;
    const now = new Date();
    await prismadb_1.default.$transaction(async (tx) => {
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                fulfillmentStatus: "READY_FOR_PICKUP",
                status: client_1.OrderStatus.READY_FOR_PICKUP,
            },
        });
        await tx.customerOrder.update({
            where: { id: orderId },
            data: { readyForPickupAt: now },
        });
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "MARKED_READY_FOR_COLLECTION",
        previousState: "PREPARING",
        newState: "READY_FOR_DISPATCH",
        description: `Goods packaged and ready for collection at store. ${notes || ""}`,
    });
    return { success: true, status: "READY_FOR_DISPATCH" };
}
exports.markReadyForCollection = markReadyForCollection;
async function recordHandoverToGhubaRider(params) {
    const { orderId, companyId, riderName, riderPhone, actor } = params;
    const now = new Date();
    await prismadb_1.default.$transaction(async (tx) => {
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                fulfillmentStatus: "DISPATCHED",
                status: client_1.OrderStatus.OUT_FOR_DELIVERY,
            },
        });
        await tx.customerOrder.update({
            where: { id: orderId },
            data: {
                handoverType: "GHUBA_RIDER",
                handoverConfirmedAt: now,
                deliveryPersonName: riderName || undefined,
                deliveryPersonContact: riderPhone || undefined,
            },
        });
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "HANDOVER_TO_RIDER",
        previousState: "READY_FOR_DISPATCH",
        newState: "DISPATCHED",
        description: `Order successfully handed over to Ghuba delivery courier (${riderName || "Authorized Rider"}).`,
    });
    return { success: true, status: "DISPATCHED" };
}
exports.recordHandoverToGhubaRider = recordHandoverToGhubaRider;
async function dispatchStoreManagedDelivery(params) {
    const { orderId, companyId, carrierName, trackingRef, actor } = params;
    await prismadb_1.default.$transaction(async (tx) => {
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                fulfillmentStatus: "DISPATCHED",
                status: client_1.OrderStatus.SHIPPED,
            },
        });
        await tx.customerOrder.update({
            where: { id: orderId },
            data: {
                handoverType: "STORE_COURIER",
                trackingNumber: trackingRef || undefined,
            },
        });
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "DISPATCHED_BY_STORE",
        previousState: "PREPARING",
        newState: "DISPATCHED",
        description: `Store dispatched order via ${carrierName || "Direct Courier"}. Tracking: ${trackingRef || "N/A"}`,
    });
    return { success: true, status: "DISPATCHED" };
}
exports.dispatchStoreManagedDelivery = dispatchStoreManagedDelivery;
async function confirmOrderDelivery(params) {
    const { orderId, companyId, proofDetails, actor } = params;
    await prismadb_1.default.$transaction(async (tx) => {
        const itemFilter = { orderId };
        if (companyId) {
            itemFilter.OR = [
                { marketplaceListing: { companyId } },
                { product: { companyId } },
            ];
        }
        await tx.orderItem.updateMany({
            where: itemFilter,
            data: {
                fulfillmentStatus: "COMPLETED",
                settlementStatus: "ELIGIBLE",
                status: client_1.OrderStatus.COMPLETED,
            },
        });
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "DELIVERY_CONFIRMED",
        previousState: "DISPATCHED",
        newState: "COMPLETED",
        description: `Delivery successfully confirmed${companyId ? ` for store ${companyId}` : ""}. Recipient: ${proofDetails?.recipientName || "Customer"}. Store items are now ELIGIBLE for settlement.`,
        metadata: proofDetails,
    });
    return { success: true, status: "COMPLETED", settlementEligibility: "ELIGIBLE" };
}
exports.confirmOrderDelivery = confirmOrderDelivery;
/* -------------------------------------------------------------------------- */
/* SETTLEMENT REQUEST & PAYOUT WORKFLOW                                       */
/* -------------------------------------------------------------------------- */
async function requestOrderSettlement(params) {
    const { orderId, companyId, requestedById, notes, actor } = params;
    const order = await prismadb_1.default.customerOrder.findUnique({
        where: { id: orderId },
        include: {
            items: {
                include: {
                    marketplaceListing: { include: { CommissionRate: true } },
                    product: true,
                },
            },
        },
    });
    if (!order)
        throw new Error("Order not found");
    const storeItems = order.items.filter((item) => item.marketplaceListing?.companyId === companyId || item.product?.companyId === companyId);
    if (!storeItems.length) {
        throw new Error("No items found for this store in this order.");
    }
    const isStoreEligible = storeItems.every((item) => item.settlementStatus === "ELIGIBLE" ||
        item.fulfillmentStatus === "COMPLETED" ||
        order.settlementEligibilityStatus === "ELIGIBLE" ||
        order.status === "COMPLETED");
    if (!isStoreEligible) {
        throw new Error(`Order items for store are not eligible for settlement yet. Fulfilment must be completed first.`);
    }
    const alreadyRequested = storeItems.every((item) => item.settlementStatus === "REQUESTED" || item.settlementStatus === "SETTLED");
    if (alreadyRequested) {
        throw new Error(`Settlement has already been requested or settled for this store's items.`);
    }
    // Calculate authoritative net payable for this store
    const financials = (0, attribution_1.attributeOrderFinancials)(order);
    const storeAttribution = financials.attributions[companyId];
    const netPayable = storeAttribution ? storeAttribution.netAmount : 0;
    if (netPayable <= 0) {
        throw new Error("No payable store balance attributed to this order.");
    }
    const now = new Date();
    await prismadb_1.default.$transaction(async (tx) => {
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                settlementStatus: "REQUESTED",
            },
        });
        await tx.customerOrder.update({
            where: { id: orderId },
            data: {
                settlementRequestedAt: now,
            },
        });
        await recomputeParentOrderState(tx, orderId);
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "SETTLEMENT_REQUESTED",
        previousState: "ELIGIBLE",
        newState: "REQUESTED",
        description: `Store requested settlement payout of KES ${netPayable.toLocaleString()}. ${notes || ""}`,
        metadata: {
            companyId,
            gross: storeAttribution?.grossAmount,
            commission: storeAttribution?.feeAmount,
            netPayable,
        },
    });
    // Notify Ghuba Finance / Super Admin
    notificationService_1.NotificationService.publishEvent({
        title: `💰 Settlement Request: KES ${netPayable.toLocaleString()}`,
        message: `Store has requested settlement for completed Order #${order.trackingNumber || order.id.slice(-6)}.`,
        eventType: "STORE_SETTLEMENT_REQUESTED",
        severity: "INFO",
        actionUrl: `/admin/marketplace-gh/payments`,
        resourceType: "payment",
        resourceId: order.id,
        recipientPolicy: { type: "SUPER_ADMINS" },
        channels: ["IN_APP", "PUSH_DESKTOP"],
        idempotencyKey: `settle_req_${order.id}`,
    }).catch(() => null);
    return { success: true, netPayable, status: "REQUESTED" };
}
exports.requestOrderSettlement = requestOrderSettlement;
async function approveAndSettleOrder(params) {
    const { orderId, companyId, adminId, paymentReference, payoutMethod = "MPESA_B2C", notes, actor } = params;
    if (!paymentReference || !paymentReference.trim()) {
        throw new Error("A valid transaction payment reference (e.g. M-Pesa receipt code) is required.");
    }
    const order = await prismadb_1.default.customerOrder.findUnique({
        where: { id: orderId },
        include: {
            items: {
                include: {
                    marketplaceListing: { include: { CommissionRate: true } },
                    product: true,
                },
            },
        },
    });
    if (!order)
        throw new Error("Order not found");
    const storeItems = order.items.filter((item) => item.marketplaceListing?.companyId === companyId || item.product?.companyId === companyId);
    const isStoreAlreadySettled = storeItems.length > 0 && storeItems.every((i) => i.settlementStatus === "SETTLED");
    if (isStoreAlreadySettled) {
        throw new Error("This store's items have already been settled for this order.");
    }
    const financials = (0, attribution_1.attributeOrderFinancials)(order);
    const storeAttribution = financials.attributions[companyId];
    const netSettlement = storeAttribution ? storeAttribution.netAmount : 0;
    const now = new Date();
    await prismadb_1.default.$transaction(async (tx) => {
        // 1. Update this store's OrderItems
        await tx.orderItem.updateMany({
            where: {
                orderId,
                OR: [
                    { marketplaceListing: { companyId } },
                    { product: { companyId } },
                ],
            },
            data: {
                settlementStatus: "SETTLED",
            },
        });
        await tx.customerOrder.update({
            where: { id: orderId },
            data: {
                settledAt: now,
            },
        });
        await recomputeParentOrderState(tx, orderId);
    });
    // 3. Credit store settlement balance and record double-entry release in ledger
    const balance = await (0, ledgerService_1.getOrCreateStoreSettlementBalance)(companyId);
    const newLifetimeWithdrawn = (0, attribution_1.roundCurrency)(balance.lifetimeWithdrawn + netSettlement);
    await prismadb_1.default.storeSettlementBalance.update({
        where: { companyId },
        data: {
            lifetimeWithdrawn: newLifetimeWithdrawn,
        },
    });
    await (0, ledgerService_1.recordLedgerEntry)({
        companyId,
        entryType: client_1.LedgerEntryType.WITHDRAWAL_RELEASE,
        amount: netSettlement,
        balanceAfter: balance.availableBalance,
        currency: "KES",
        reference: paymentReference.trim(),
        operatorId: adminId,
        description: `Ghuba Marketplace settlement payout for Order #${order.trackingNumber || order.id.slice(-6)}. Net transferred: KES ${netSettlement.toLocaleString()} via ${payoutMethod}.`,
        metadata: {
            orderId,
            trackingNumber: order.trackingNumber,
            paymentReference: paymentReference.trim(),
            gross: storeAttribution?.grossAmount,
            commission: storeAttribution?.feeAmount,
            netSettlement,
            notes,
        },
    });
    await appendOrderAudit(orderId, {
        actor,
        action: "SETTLEMENT_COMPLETED",
        previousState: "REQUESTED",
        newState: "SETTLED",
        description: `Settlement payout approved and executed. Reference: ${paymentReference.trim()}. Net: KES ${netSettlement.toLocaleString()}`,
        reference: paymentReference.trim(),
    });
    // Notify Store Owner
    notificationService_1.NotificationService.publishEvent({
        title: `🎉 Settlement Paid: KES ${netSettlement.toLocaleString()}`,
        message: `Ghuba has transferred your settlement for Order #${order.trackingNumber || order.id.slice(-6)}. Reference: ${paymentReference.trim()}`,
        eventType: "STORE_SETTLEMENT_PAID",
        severity: "INFO",
        companyId,
        actionUrl: `/admin/customerorders?orderId=${order.id}&tab=ghuba`,
        resourceType: "payment",
        resourceId: order.id,
        recipientPolicy: { type: "STORE_ADMINS" },
        channels: ["IN_APP", "EMAIL", "PUSH_ANDROID", "PUSH_DESKTOP"],
        idempotencyKey: `settled_${order.id}_${paymentReference.trim()}`,
    }).catch(() => null);
    return { success: true, netSettlement, paymentReference: paymentReference.trim(), status: "SETTLED" };
}
exports.approveAndSettleOrder = approveAndSettleOrder;
/* -------------------------------------------------------------------------- */
/* ORDER-SPECIFIC ADMIN <-> STORE COMMUNICATION                                */
/* -------------------------------------------------------------------------- */
async function sendGhubaOrderMessage(params) {
    const { orderId, companyId, senderId, senderRole, senderName, message, messageType = "TEXT", metadata } = params;
    if (!message || !message.trim()) {
        throw new Error("Message content is required.");
    }
    // Create message record
    const msgRecord = await prismadb_1.default.ghubaOrderMessage.create({
        data: {
            orderId,
            companyId,
            senderId,
            senderRole,
            senderName,
            message: message.trim(),
            messageType,
            metadata: metadata || undefined,
            readByAdmin: senderRole === "GHUBA_ADMIN",
            readByStore: senderRole === "STORE_OWNER",
        },
    });
    // Log in timeline
    await appendOrderAudit(orderId, {
        actor: {
            id: senderId,
            name: senderName,
            role: senderRole,
        },
        action: "ORDER_MESSAGE_SENT",
        newState: messageType,
        description: `[${senderRole}]: ${message.trim().slice(0, 120)}${message.length > 120 ? "..." : ""}`,
    });
    // Dispatch real-time notification to the counterparty
    if (senderRole === "GHUBA_ADMIN") {
        // Notify Store Owner
        notificationService_1.NotificationService.publishEvent({
            title: `Message from Ghuba Admin: Order #${orderId.slice(-6)}`,
            message: message.trim(),
            eventType: "ORDER_ADMIN_MESSAGE",
            severity: "INFO",
            companyId,
            actionUrl: `/admin/customerorders?orderId=${orderId}&tab=ghuba`,
            resourceType: "message",
            resourceId: msgRecord.id,
            recipientPolicy: { type: "STORE_ADMINS" },
            channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
            idempotencyKey: `msg_${msgRecord.id}`,
        }).catch(() => null);
    }
    else if (senderRole === "STORE_OWNER") {
        // Notify Ghuba Super Admins
        notificationService_1.NotificationService.publishEvent({
            title: `Store Reply on Order #${orderId.slice(-6)}`,
            message: `Store ${senderName}: "${message.trim()}"`,
            eventType: "ORDER_STORE_REPLY",
            severity: "INFO",
            actionUrl: `/admin/marketplace-gh/orders?orderId=${orderId}`,
            resourceType: "message",
            resourceId: msgRecord.id,
            recipientPolicy: { type: "SUPER_ADMINS" },
            channels: ["IN_APP", "PUSH_DESKTOP"],
            idempotencyKey: `msg_${msgRecord.id}`,
        }).catch(() => null);
    }
    return msgRecord;
}
exports.sendGhubaOrderMessage = sendGhubaOrderMessage;
async function getGhubaOrderMessages(orderId, companyId) {
    const where = { orderId };
    if (companyId) {
        where.companyId = companyId;
    }
    return await prismadb_1.default.ghubaOrderMessage.findMany({
        where,
        orderBy: { createdAt: "asc" },
    });
}
exports.getGhubaOrderMessages = getGhubaOrderMessages;
