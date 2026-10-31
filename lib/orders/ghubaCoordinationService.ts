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

import prisma from "@/server/db/prismadb";
import { OrderStatus, PaymentStatus, LedgerEntryType } from "@prisma/client";
import {
  FulfillmentResponsibility,
  StoreConfirmationStatus,
  GhubaFulfillmentStage,
  SettlementEligibilityStatus,
  GhubaOrderAuditEntry,
  GhubaStoreOrderPackage,
  GhubaStoreItemSummary,
  GhubaMessageType,
} from "@/types/ghuba-order";
import { roundCurrency, attributeOrderFinancials } from "@/lib/payments/attribution";
import { NotificationService } from "@/lib/notifications/notificationService";
import { getOrCreateStoreSettlementBalance, recordLedgerEntry } from "@/lib/payments/ledgerService";
import crypto from "crypto";

/* -------------------------------------------------------------------------- */
/* AUDIT TIMELINE HELPER                                                      */
/* -------------------------------------------------------------------------- */

export async function appendOrderAudit(
  orderId: string,
  entry: Omit<GhubaOrderAuditEntry, "id" | "timestamp"> & { timestamp?: string }
): Promise<GhubaOrderAuditEntry> {
  const auditRecord: GhubaOrderAuditEntry = {
    id: `AUD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    timestamp: entry.timestamp || new Date().toISOString(),
    actor: entry.actor,
    action: entry.action,
    previousState: entry.previousState ?? null,
    newState: entry.newState,
    description: entry.description,
    reference: entry.reference ?? null,
    metadata: entry.metadata ?? undefined,
  };

  const order = await prisma.customerOrder.findUnique({
    where: { id: orderId },
    select: { orderAudits: true },
  });

  const existingAudits = Array.isArray(order?.orderAudits) ? (order!.orderAudits as any[]) : [];
  const updatedAudits = [...existingAudits, auditRecord];

  await prisma.customerOrder.update({
    where: { id: orderId },
    data: { orderAudits: updatedAudits as any },
  });

  return auditRecord;
}

/* -------------------------------------------------------------------------- */
/* ORDER DATA RESOLUTION & TENANT FILTERING                                   */
/* -------------------------------------------------------------------------- */

export function deriveFulfillmentStage(order: any, itemSummary?: GhubaStoreItemSummary): GhubaFulfillmentStage {
  const storeStatus = (itemSummary?.storeConfirmationStatus || (order as any).storeConfirmationStatus || "PENDING").toUpperCase();
  const fulfillmentStatus = (itemSummary?.fulfillmentStatus || (order as any).deliveryStatus || "").toUpperCase();
  const orderStatus = String(order.status || "").toUpperCase();
  const settlementStatus = String((order as any).settlementEligibilityStatus || "PENDING_FULFILLMENT").toUpperCase();

  if (storeStatus === "DECLINED") return "DECLINED";
  if (storeStatus === "UNAVAILABLE") return "UNAVAILABLE";
  if (orderStatus === "CANCELLED") return "CANCELLED";
  if (orderStatus === "DISPUTED") return "DISPUTED";
  if (orderStatus === "REFUNDED") return "REFUNDED";

  if (settlementStatus === "SETTLED") return "SETTLED";
  if (settlementStatus === "PROCESSING") return "SETTLEMENT_PROCESSING";
  if (settlementStatus === "REQUESTED") return "SETTLEMENT_REQUESTED";

  if (orderStatus === "COMPLETED" || fulfillmentStatus.includes("DELIVERED") || fulfillmentStatus.includes("COMPLETED")) {
    return "COMPLETED";
  }

  if (
    fulfillmentStatus.includes("OUT_FOR_DELIVERY") ||
    fulfillmentStatus.includes("DISPATCHED") ||
    orderStatus === "SHIPPED" ||
    orderStatus === "OUT_FOR_DELIVERY"
  ) {
    return "DISPATCHED";
  }

  if (fulfillmentStatus.includes("READY") || orderStatus === "READY_FOR_PICKUP") {
    return "READY_FOR_DISPATCH";
  }

  if (fulfillmentStatus.includes("PREPARING") || storeStatus === "ACCEPTED") {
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

export async function getGhubaOrderPackages(options: {
  companyId?: string; // If provided, limits to items owned by this store
  stage?: string;
  orderId?: string;
  search?: string;
  limit?: number;
  skip?: number;
}): Promise<{
  packages: GhubaStoreOrderPackage[];
  total: number;
}> {
  const { companyId, stage, orderId, search, limit = 50, skip = 0 } = options;

  const whereClause: any = {
    OR: [
      { channel: "GHUBA" },
      { orderSource: "GHUBA" },
      { items: { some: { marketplaceListingId: { not: null } } } },
      { items: { some: { marketplaceListing: { showOnGhuba: true } } } },
    ],
  };

  if (orderId) {
    whereClause.id = orderId;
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
    prisma.customerOrder.findMany({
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
    prisma.customerOrder.count({ where: whereClause }),
  ]);

  const packages: GhubaStoreOrderPackage[] = [];

  for (const order of rawOrders) {
    // Financial attribution
    const financials = attributeOrderFinancials(order as any);

    // Group items by store companyId
    const storeItemsMap: Record<string, typeof order.items> = {};
    for (const item of order.items) {
      const itemCompanyId =
        item.marketplaceListing?.companyId ||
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
      const storeCompany =
        storeItems[0]?.marketplaceListing?.company ||
        storeItems[0]?.product?.company ||
        order.Company;

      const storeAttribution = financials.attributions[storeId];
      const storeGross = storeAttribution?.grossAmount ?? storeItems.reduce((acc, i) => acc + (i.totalPrice || i.price * i.quantity), 0);
      const storeCommission = storeAttribution?.feeAmount ?? roundCurrency(storeGross * 0.05);
      const storeNet = storeAttribution?.netAmount ?? roundCurrency(storeGross - storeCommission);

      const itemsSummaries: GhubaStoreItemSummary[] = storeItems.map((item) => {
        const listing = item.marketplaceListing;
        const commRate = listing?.CommissionRate?.rate ?? 0.05;
        const itemGross = Number(item.totalPrice ?? item.price * item.quantity);
        const itemComm = roundCurrency(itemGross * commRate);

        return {
          orderItemId: item.id,
          marketplaceListingId: item.marketplaceListingId,
          productId: item.productId,
          productName: listing?.name || (item as any).name || "Product",
          productImage: Array.isArray(listing?.images) && listing.images.length > 0 ? String(listing.images[0]) : null,
          quantity: item.quantity,
          unitPrice: item.price,
          totalPrice: itemGross,
          commissionRate: commRate,
          ghubaCommission: itemComm,
          expectedNetSettlement: roundCurrency(itemGross - itemComm),
          storeConfirmationStatus: ((item as any).storeConfirmationStatus || (order as any).storeConfirmationStatus || "PENDING") as StoreConfirmationStatus,
          fulfillmentStatus: (item as any).fulfillmentStatus || (order as any).deliveryStatus || "PENDING",
          declineReason: (item as any).storeDeclineReason || (order as any).storeDeclineReason || null,
        };
      });

      const overallStage = deriveFulfillmentStage(order, itemsSummaries[0]);

      if (stage && stage.toUpperCase() !== "ALL" && overallStage !== stage.toUpperCase()) {
        continue;
      }

      const shippingAddr = order.shippingAddress as any;
      const deliveryLocation = typeof shippingAddr === "string" 
        ? shippingAddr 
        : (shippingAddr?.address || shippingAddr?.city || shippingAddr?.location || order.notes || "Store Pickup / Direct Address");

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
        fulfillmentResponsibility: ((order as any).fulfillmentResponsibility || "STORE_MANAGED") as FulfillmentResponsibility,
        storeConfirmationStatus: ((order as any).storeConfirmationStatus || "PENDING") as StoreConfirmationStatus,
        overallStage,
        settlementEligibilityStatus: ((order as any).settlementEligibilityStatus || "PENDING_FULFILLMENT") as SettlementEligibilityStatus,
        estimatedPrepTime: (order as any).estimatedPrepTime || null,
        readyForPickupAt: (order as any).readyForPickupAt ? new Date((order as any).readyForPickupAt).toISOString() : null,
        items: itemsSummaries,
        createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: order.updatedAt ? new Date(order.updatedAt).toISOString() : new Date().toISOString(),
      });
    }
  }

  return { packages, total };
}

/* -------------------------------------------------------------------------- */
/* STORE CONFIRMATION & ORDER ACCEPTANCE ACTIONS                              */
/* -------------------------------------------------------------------------- */

export async function confirmProductAvailability(params: {
  orderId: string;
  companyId: string;
  isAvailable: boolean;
  estimatedPrepTime?: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, isAvailable, estimatedPrepTime, actor } = params;

  const order = await prisma.customerOrder.findUnique({
    where: { id: orderId },
    include: { items: { include: { marketplaceListing: true } } },
  });

  if (!order) throw new Error("Order not found");

  const newStatus: StoreConfirmationStatus = isAvailable ? "CONFIRMED_AVAILABLE" : "UNAVAILABLE";
  const newDeliveryStatus = isAvailable ? "Availability Confirmed" : "Product Unavailable";

  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        storeConfirmationStatus: newStatus as any,
        estimatedPrepTime: estimatedPrepTime || undefined,
        deliveryStatus: newDeliveryStatus,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        storeConfirmationStatus: newStatus as any,
      } as any,
    });
  });

  await appendOrderAudit(orderId, {
    actor,
    action: "AVAILABILITY_CONFIRMED",
    previousState: (order as any).storeConfirmationStatus || "PENDING",
    newState: newStatus,
    description: isAvailable
      ? `Store confirmed product availability. Estimated prep time: ${estimatedPrepTime || "Immediate"}.`
      : `Store reported product as UNAVAILABLE.`,
  });

  // Notify Ghuba Admins
  NotificationService.publishEvent({
    title: isAvailable ? `Order #${order.trackingNumber}: Product Available` : `🚨 Product Unavailable: Order #${order.trackingNumber}`,
    message: isAvailable 
      ? `Store confirmed availability for Order #${order.trackingNumber || order.id.slice(-6)} (Prep: ${estimatedPrepTime || "Normal"}).`
      : `Store reported product unavailable for Order #${order.trackingNumber || order.id.slice(-6)}. Action required.`,
    eventType: isAvailable ? "STORE_AVAILABILITY_CONFIRMED" : "PRODUCT_UNAVAILABLE_ALERT",
    severity: isAvailable ? "INFO" : "WARNING",
    actionUrl: `/admin/marketplace-gh/orders?orderId=${order.id}`,
    resourceType: "order",
    resourceId: order.id,
    recipientPolicy: { type: "PLATFORM_SUPER_ADMINS" },
    channels: ["IN_APP", "PUSH_DESKTOP"],
    idempotencyKey: `avail_${order.id}_${Date.now()}`,
  }).catch(() => null);

  return { success: true, status: newStatus };
}

export async function acceptStoreOrder(params: {
  orderId: string;
  companyId: string;
  estimatedPrepTime?: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, estimatedPrepTime, actor } = params;

  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        storeConfirmationStatus: "ACCEPTED" as any,
        status: OrderStatus.PROCESSING,
        deliveryStatus: "Accepted - Preparing",
        estimatedPrepTime: estimatedPrepTime || undefined,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        storeConfirmationStatus: "ACCEPTED" as any,
        fulfillmentStatus: "PREPARING" as any,
        status: OrderStatus.PROCESSING,
      } as any,
    });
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

export async function declineStoreOrder(params: {
  orderId: string;
  companyId: string;
  reason: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, reason, actor } = params;

  if (!reason || !reason.trim()) {
    throw new Error("A clear reason for declining the order is mandatory.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        storeConfirmationStatus: "DECLINED" as any,
        storeDeclineReason: reason.trim(),
        deliveryStatus: "Declined by Merchant",
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        storeConfirmationStatus: "DECLINED" as any,
        storeDeclineReason: reason.trim(),
        fulfillmentStatus: "DECLINED" as any,
      } as any,
    });
  });

  await appendOrderAudit(orderId, {
    actor,
    action: "ORDER_DECLINED",
    previousState: "PENDING",
    newState: "DECLINED",
    description: `Store declined order. Reason: ${reason}`,
  });

  // Urgent notification to Ghuba Admin
  NotificationService.publishEvent({
    title: `🚨 Store Declined Order #${orderId.slice(-6)}`,
    message: `Store declined order with reason: "${reason}". Immediate administrator intervention required.`,
    eventType: "STORE_ORDER_DECLINED",
    severity: "CRITICAL",
    actionUrl: `/admin/marketplace-gh/orders?orderId=${orderId}`,
    resourceType: "order",
    resourceId: orderId,
    recipientPolicy: { type: "PLATFORM_SUPER_ADMINS" },
    channels: ["IN_APP", "EMAIL", "PUSH_DESKTOP"],
    idempotencyKey: `decline_${orderId}_${Date.now()}`,
  }).catch(() => null);

  return { success: true, status: "DECLINED", reason };
}

/* -------------------------------------------------------------------------- */
/* DUAL FULFILMENT & RESPONSIBILITY TOGGLE                                     */
/* -------------------------------------------------------------------------- */

export async function setFulfillmentResponsibility(params: {
  orderId: string;
  responsibility: FulfillmentResponsibility;
  actor: { id: string; name: string; role: any };
  instructions?: string;
}) {
  const { orderId, responsibility, actor, instructions } = params;

  await prisma.customerOrder.update({
    where: { id: orderId },
    data: {
      fulfillmentResponsibility: responsibility as any,
      notes: instructions ? `[Fulfillment Note: ${instructions}]` : undefined,
    } as any,
  });

  await appendOrderAudit(orderId, {
    actor,
    action: "FULFILLMENT_RESPONSIBILITY_ASSIGNED",
    newState: responsibility,
    description: `Fulfillment responsibility assigned to ${responsibility === "GHUBA_MANAGED" ? "Ghuba Marketplace" : "Product Store"}. ${instructions || ""}`,
  });

  return { success: true, responsibility };
}

export async function markReadyForCollection(params: {
  orderId: string;
  companyId: string;
  notes?: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, notes, actor } = params;

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.READY_FOR_PICKUP,
        deliveryStatus: "Ready for Collection",
        readyForPickupAt: now,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        fulfillmentStatus: "READY_FOR_PICKUP" as any,
        status: OrderStatus.READY_FOR_PICKUP,
      } as any,
    });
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

export async function recordHandoverToGhubaRider(params: {
  orderId: string;
  companyId: string;
  riderName?: string;
  riderPhone?: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, riderName, riderPhone, actor } = params;

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        handoverType: "GHUBA_RIDER",
        handoverConfirmedAt: now,
        status: OrderStatus.OUT_FOR_DELIVERY,
        deliveryStatus: `Handed over to Rider ${riderName || ""}`.trim(),
        deliveryPersonName: riderName || undefined,
        deliveryPersonContact: riderPhone || undefined,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        fulfillmentStatus: "DISPATCHED" as any,
        status: OrderStatus.OUT_FOR_DELIVERY,
      } as any,
    });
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

export async function dispatchStoreManagedDelivery(params: {
  orderId: string;
  companyId: string;
  carrierName?: string;
  trackingRef?: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, carrierName, trackingRef, actor } = params;

  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        handoverType: "STORE_COURIER",
        status: OrderStatus.SHIPPED,
        deliveryStatus: `Dispatched via ${carrierName || "Store Courier"}`,
        trackingNumber: trackingRef || undefined,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        fulfillmentStatus: "DISPATCHED" as any,
        status: OrderStatus.SHIPPED,
      } as any,
    });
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

export async function confirmOrderDelivery(params: {
  orderId: string;
  proofDetails?: {
    signatureUrl?: string;
    imageUrl?: string;
    recipientName?: string;
    notes?: string;
  };
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, proofDetails, actor } = params;

  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.COMPLETED,
        deliveryStatus: "Delivered",
        settlementEligibilityStatus: "ELIGIBLE" as any,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: { orderId },
      data: {
        fulfillmentStatus: "COMPLETED" as any,
        settlementStatus: "ELIGIBLE" as any,
        status: OrderStatus.COMPLETED,
      } as any,
    });
  });

  await appendOrderAudit(orderId, {
    actor,
    action: "DELIVERY_CONFIRMED",
    previousState: "DISPATCHED",
    newState: "COMPLETED",
    description: `Delivery successfully confirmed. Recipient: ${proofDetails?.recipientName || "Customer"}. Order is now ELIGIBLE for store settlement.`,
    metadata: proofDetails,
  });

  return { success: true, status: "COMPLETED", settlementEligibility: "ELIGIBLE" };
}

/* -------------------------------------------------------------------------- */
/* SETTLEMENT REQUEST & PAYOUT WORKFLOW                                       */
/* -------------------------------------------------------------------------- */

export async function requestOrderSettlement(params: {
  orderId: string;
  companyId: string;
  requestedById: string;
  notes?: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, requestedById, notes, actor } = params;

  const order = await prisma.customerOrder.findUnique({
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

  if (!order) throw new Error("Order not found");

  const currentEligibility = (order as any).settlementEligibilityStatus || "PENDING_FULFILLMENT";
  if (currentEligibility !== "ELIGIBLE" && (order as any).deliveryStatus !== "Delivered" && order.status !== "COMPLETED") {
    throw new Error(`Order #${order.trackingNumber || order.id} is not eligible for settlement yet. Fulfillment must be completed first.`);
  }

  if (currentEligibility === "REQUESTED" || currentEligibility === "PROCESSING" || currentEligibility === "SETTLED") {
    throw new Error(`Settlement has already been ${currentEligibility.toLowerCase()} for this order.`);
  }

  // Calculate authoritative net payable for this store
  const financials = attributeOrderFinancials(order as any);
  const storeAttribution = financials.attributions[companyId];
  const netPayable = storeAttribution ? storeAttribution.netAmount : 0;

  if (netPayable <= 0) {
    throw new Error("No payable store balance attributed to this order.");
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        settlementEligibilityStatus: "REQUESTED" as any,
        settlementRequestedAt: now,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        settlementStatus: "REQUESTED" as any,
      } as any,
    });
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
  NotificationService.publishEvent({
    title: `💰 Settlement Request: KES ${netPayable.toLocaleString()}`,
    message: `Store has requested settlement for completed Order #${order.trackingNumber || order.id.slice(-6)}.`,
    eventType: "STORE_SETTLEMENT_REQUESTED",
    severity: "INFO",
    actionUrl: `/admin/marketplace-gh/payments`,
    resourceType: "settlement",
    resourceId: order.id,
    recipientPolicy: { type: "PLATFORM_SUPER_ADMINS" },
    channels: ["IN_APP", "PUSH_DESKTOP"],
    idempotencyKey: `settle_req_${order.id}`,
  }).catch(() => null);

  return { success: true, netPayable, status: "REQUESTED" };
}

export async function approveAndSettleOrder(params: {
  orderId: string;
  companyId: string;
  adminId: string;
  paymentReference: string;
  payoutMethod?: string;
  notes?: string;
  actor: { id: string; name: string; role: any };
}) {
  const { orderId, companyId, adminId, paymentReference, payoutMethod = "MPESA_B2C", notes, actor } = params;

  if (!paymentReference || !paymentReference.trim()) {
    throw new Error("A valid transaction payment reference (e.g. M-Pesa receipt code) is required.");
  }

  const order = await prisma.customerOrder.findUnique({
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

  if (!order) throw new Error("Order not found");

  const currentEligibility = (order as any).settlementEligibilityStatus;
  if (currentEligibility === "SETTLED") {
    throw new Error("This order has already been settled.");
  }

  const financials = attributeOrderFinancials(order as any);
  const storeAttribution = financials.attributions[companyId];
  const netSettlement = storeAttribution ? storeAttribution.netAmount : 0;

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    // 1. Update CustomerOrder & OrderItem status
    await tx.customerOrder.update({
      where: { id: orderId },
      data: {
        settlementEligibilityStatus: "SETTLED" as any,
        settledAt: now,
      } as any,
    });

    await tx.orderItem.updateMany({
      where: {
        orderId,
        marketplaceListing: { companyId },
      },
      data: {
        settlementStatus: "SETTLED" as any,
      } as any,
    });

    // 2. Update Payment records to SETTLED
    await tx.payment.updateMany({
      where: { orderId },
      data: {
        settlementStatus: "SETTLED",
        settledAt: now,
      },
    });
  });

  // 3. Credit store settlement balance and record double-entry release in ledger
  const balance = await getOrCreateStoreSettlementBalance(companyId);
  const newLifetimeWithdrawn = roundCurrency(balance.lifetimeWithdrawn + netSettlement);

  await prisma.storeSettlementBalance.update({
    where: { companyId },
    data: {
      lifetimeWithdrawn: newLifetimeWithdrawn,
    },
  });

  await recordLedgerEntry({
    companyId,
    entryType: LedgerEntryType.WITHDRAWAL_RELEASE,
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
  NotificationService.publishEvent({
    title: `🎉 Settlement Paid: KES ${netSettlement.toLocaleString()}`,
    message: `Ghuba has transferred your settlement for Order #${order.trackingNumber || order.id.slice(-6)}. Reference: ${paymentReference.trim()}`,
    eventType: "STORE_SETTLEMENT_PAID",
    severity: "INFO",
    companyId,
    actionUrl: `/admin/customerorders?orderId=${order.id}&tab=ghuba`,
    resourceType: "settlement",
    resourceId: order.id,
    recipientPolicy: { type: "STORE_ADMINS" },
    channels: ["IN_APP", "EMAIL", "PUSH_ANDROID", "PUSH_DESKTOP"],
    idempotencyKey: `settled_${order.id}_${paymentReference.trim()}`,
  }).catch(() => null);

  return { success: true, netSettlement, paymentReference: paymentReference.trim(), status: "SETTLED" };
}

/* -------------------------------------------------------------------------- */
/* ORDER-SPECIFIC ADMIN <-> STORE COMMUNICATION                                */
/* -------------------------------------------------------------------------- */

export async function sendGhubaOrderMessage(params: {
  orderId: string;
  companyId: string;
  senderId: string;
  senderRole: "GHUBA_ADMIN" | "STORE_OWNER" | "SYSTEM" | "RIDER";
  senderName: string;
  message: string;
  messageType?: GhubaMessageType;
  metadata?: Record<string, any>;
}) {
  const { orderId, companyId, senderId, senderRole, senderName, message, messageType = "TEXT", metadata } = params;

  if (!message || !message.trim()) {
    throw new Error("Message content is required.");
  }

  // Create message record
  const msgRecord = await (prisma as any).ghubaOrderMessage.create({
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
    NotificationService.publishEvent({
      title: `Message from Ghuba Admin: Order #${orderId.slice(-6)}`,
      message: message.trim(),
      eventType: "ORDER_ADMIN_MESSAGE",
      severity: "INFO",
      companyId,
      actionUrl: `/admin/customerorders?orderId=${orderId}&tab=ghuba`,
      resourceType: "order_message",
      resourceId: msgRecord.id,
      recipientPolicy: { type: "STORE_ADMINS" },
      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      idempotencyKey: `msg_${msgRecord.id}`,
    }).catch(() => null);
  } else if (senderRole === "STORE_OWNER") {
    // Notify Ghuba Super Admins
    NotificationService.publishEvent({
      title: `Store Reply on Order #${orderId.slice(-6)}`,
      message: `Store ${senderName}: "${message.trim()}"`,
      eventType: "ORDER_STORE_REPLY",
      severity: "INFO",
      actionUrl: `/admin/marketplace-gh/orders?orderId=${orderId}`,
      resourceType: "order_message",
      resourceId: msgRecord.id,
      recipientPolicy: { type: "PLATFORM_SUPER_ADMINS" },
      channels: ["IN_APP", "PUSH_DESKTOP"],
      idempotencyKey: `msg_${msgRecord.id}`,
    }).catch(() => null);
  }

  return msgRecord;
}

export async function getGhubaOrderMessages(orderId: string, companyId?: string) {
  const where: any = { orderId };
  if (companyId) {
    where.companyId = companyId;
  }

  return await (prisma as any).ghubaOrderMessage.findMany({
    where,
    orderBy: { createdAt: "asc" },
  });
}
