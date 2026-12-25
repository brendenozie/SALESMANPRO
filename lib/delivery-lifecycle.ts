import prisma from "@/server/db/prismadb";
import { retryOnConflict } from "@/lib/retryOnConflict";
import { DeliveryStatus } from "@prisma/client";
import { invalidateLogisticsDashboardCache } from "@/lib/logistics/tenantGuards";
import { isRestaurantCompany } from "@/lib/restaurant/orderPolicies";
import { transitionRestaurantOrder, type OrderAction } from "@/lib/restaurant/orderLifecycle";
import { isShipment, notifyShipmentTeam, queueShipmentUpdate, sendSoon, teamNoticeFor } from "@/lib/logistics/shipmentNotifier";
import { failureReason as reasonLabel, isRealProof, PIN_PENDING } from "@/lib/logistics/shipmentView";

export const VALID_DELIVERY_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  DRAFT: ['REQUESTED', 'QUOTED', 'PENDING_PAYMENT', 'CANCELLED'],
  PENDING: ['CONFIRMED', 'ASSIGNED', 'DRIVER_ASSIGNED', 'SCHEDULED', 'REQUESTED', 'CANCELLED', 'ON_HOLD'],
  REQUESTED: ['QUOTED', 'PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED'],
  QUOTED: ['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED'],
  PENDING_PAYMENT: ['CONFIRMED', 'CANCELLED', 'FAILED'],
  CONFIRMED: ['SCHEDULED', 'DRIVER_ASSIGNED', 'ASSIGNED', 'CANCELLED', 'ON_HOLD'],
  SCHEDULED: ['DRIVER_ASSIGNED', 'ASSIGNED', 'CANCELLED', 'RESCHEDULED', 'ON_HOLD'],
  DRIVER_ASSIGNED: ['DRIVER_EN_ROUTE_TO_PICKUP', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'FAILED_PICKUP', 'RESCHEDULED', 'CANCELLED', 'ON_HOLD'],
  ASSIGNED: ['DRIVER_EN_ROUTE_TO_PICKUP', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'INPROGRESS', 'FAILED_PICKUP', 'RESCHEDULED', 'CANCELLED', 'ON_HOLD'],
  DRIVER_EN_ROUTE_TO_PICKUP: ['ARRIVED_AT_PICKUP', 'PICKED_UP', 'FAILED_PICKUP', 'CANCELLED'],
  ARRIVED_AT_PICKUP: ['ORDER_COLLECTED', 'PICKED_UP', 'FAILED_PICKUP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'INPROGRESS', 'ARRIVED_AT_DESTINATION', 'OUT_FOR_DELIVERY', 'FAILED_DELIVERY', 'RETURNED', 'ON_HOLD'],
  IN_TRANSIT: ['ARRIVED_AT_DROPOFF', 'ARRIVED_AT_DESTINATION', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED_DELIVERY', 'RETURNED', 'ON_HOLD'],
  INPROGRESS: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'FAILED_DELIVERY', 'RETURNED'],
  ARRIVED_AT_DESTINATION: ['OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'COMPLETED', 'FAILED_DELIVERY', 'RETURNED'],
  DELIVERED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  FAILED: ['RESCHEDULED'],
  FAILED_PICKUP: ['RESCHEDULED', 'CANCELLED'],
  FAILED_DELIVERY: ['RESCHEDULED', 'RETURNED', 'CANCELLED'],
  RESCHEDULED: ['SCHEDULED', 'DRIVER_ASSIGNED', 'CANCELLED'],
  RETURNED: ['COMPLETED', 'CANCELLED'],
  ON_HOLD: ['CONFIRMED', 'SCHEDULED', 'DRIVER_ASSIGNED', 'IN_TRANSIT', 'CANCELLED'],
  SEARCHING_FOR_RIDER: ['OFFERED', 'BIDDING', 'RIDER_ASSIGNED', 'ASSIGNED', 'EXPIRED', 'CANCELLED'],
  OFFERED: ['RIDER_ASSIGNED', 'ASSIGNED', 'BIDDING', 'SEARCHING_FOR_RIDER', 'EXPIRED', 'CANCELLED'],
  BIDDING: ['RIDER_ASSIGNED', 'ASSIGNED', 'SEARCHING_FOR_RIDER', 'EXPIRED', 'CANCELLED'],
  RIDER_ASSIGNED: ['RIDER_EN_ROUTE_TO_PICKUP', 'DRIVER_EN_ROUTE_TO_PICKUP', 'ARRIVED_AT_PICKUP', 'ORDER_COLLECTED', 'PICKED_UP', 'CANCELLED', 'DISPUTED'],
  RIDER_EN_ROUTE_TO_PICKUP: ['ARRIVED_AT_PICKUP', 'ORDER_COLLECTED', 'PICKED_UP', 'FAILED_PICKUP', 'CANCELLED', 'DISPUTED'],
  ORDER_COLLECTED: ['IN_TRANSIT', 'ARRIVED_AT_DROPOFF', 'ARRIVED_AT_DESTINATION', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DISPUTED', 'RETURNED'],
  ARRIVED_AT_DROPOFF: ['DELIVERED', 'FAILED_DELIVERY', 'DISPUTED'],
  EXPIRED: ['SEARCHING_FOR_RIDER', 'CANCELLED', 'REQUESTED'],
  DISPUTED: ['COMPLETED', 'CANCELLED', 'DELIVERED', 'RETURNED']
};

export interface StatusTransitionPayload {
  deliveryId: string;
  nextStatus?: DeliveryStatus;
  targetStatus?: DeliveryStatus;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  note?: string;
  lat?: number;
  lng?: number;
  locationName?: string;
  failureReason?: string;
  /** Extra words for the customer's message, for example why it was cancelled. */
  customerNote?: string;
  signatureUrl?: string;
  imageUrl?: string;
  otpCode?: string;
  recipientName?: string;
  recipientPhone?: string;
  forceOverride?: boolean;
  skipProofCheck?: boolean;
  /** The person handing over must prove it: a PIN that was only issued does not count as proof. */
  requirePin?: boolean;
  proof?: {
    type?: string;
    signatureUrl?: string;
    imageUrl?: string;
    otpCode?: string;
    recipientName?: string;
    recipientPhone?: string;
    notes?: string;
  };
}

export function isValidTransition(currentStatus: DeliveryStatus, nextStatus: DeliveryStatus): boolean {
  if (currentStatus === nextStatus) return true;
  const allowed = VALID_DELIVERY_TRANSITIONS[currentStatus] || [];
  return allowed.includes(nextStatus);
}

export const isValidDeliveryTransition = isValidTransition;

/** What the linked order shows at each delivery step. */
export const ORDER_STATE_FOR: Partial<Record<DeliveryStatus, { status: string; deliveryStatus: string }>> = {
  CONFIRMED: { status: 'PROCESSING', deliveryStatus: 'Confirmed' },
  SCHEDULED: { status: 'PROCESSING', deliveryStatus: 'Scheduled' },
  DRIVER_ASSIGNED: { status: 'PROCESSING', deliveryStatus: 'Driver Assigned' },
  ASSIGNED: { status: 'PROCESSING', deliveryStatus: 'Assigned' },
  DRIVER_EN_ROUTE_TO_PICKUP: { status: 'PROCESSING', deliveryStatus: 'Driver En Route' },
  ARRIVED_AT_PICKUP: { status: 'PROCESSING', deliveryStatus: 'At Pickup' },
  PICKED_UP: { status: 'SHIPPED', deliveryStatus: 'Picked Up' },
  IN_TRANSIT: { status: 'SHIPPED', deliveryStatus: 'In Transit' },
  INPROGRESS: { status: 'SHIPPED', deliveryStatus: 'In Progress' },
  ARRIVED_AT_DESTINATION: { status: 'SHIPPED', deliveryStatus: 'Arrived at Destination' },
  OUT_FOR_DELIVERY: { status: 'OUT_FOR_DELIVERY', deliveryStatus: 'Out For Delivery' },
  DELIVERED: { status: 'COMPLETED', deliveryStatus: 'Delivered' },
  COMPLETED: { status: 'COMPLETED', deliveryStatus: 'Completed' },
  FAILED: { status: 'FAILED', deliveryStatus: 'Failed' },
  FAILED_PICKUP: { status: 'FAILED', deliveryStatus: 'Pickup Failed' },
  FAILED_DELIVERY: { status: 'FAILED', deliveryStatus: 'Delivery Failed' },
  CANCELLED: { status: 'CANCELLED', deliveryStatus: 'Cancelled' },
  // OrderStatus has no RETURNED or ON_HOLD: writing them failed the whole change.
  RETURNED: { status: 'FAILED', deliveryStatus: 'Returned' },
  ON_HOLD: { status: 'PROCESSING', deliveryStatus: 'On Hold' },
  SEARCHING_FOR_RIDER: { status: 'PROCESSING', deliveryStatus: 'Searching for Rider' },
  OFFERED: { status: 'PROCESSING', deliveryStatus: 'Offered to Rider' },
  BIDDING: { status: 'PROCESSING', deliveryStatus: 'Bidding Open' },
  RIDER_ASSIGNED: { status: 'PROCESSING', deliveryStatus: 'Rider Assigned' },
  RIDER_EN_ROUTE_TO_PICKUP: { status: 'PROCESSING', deliveryStatus: 'Rider En Route' },
  ORDER_COLLECTED: { status: 'SHIPPED', deliveryStatus: 'Order Collected' },
  ARRIVED_AT_DROPOFF: { status: 'OUT_FOR_DELIVERY', deliveryStatus: 'Arrived at Dropoff' },
  EXPIRED: { status: 'PENDING', deliveryStatus: 'Request Expired' },
  DISPUTED: { status: 'DISPUTED', deliveryStatus: 'Disputed' },
};

/** What a delivery step means for the restaurant order it carries. */
function restaurantActionFor(status: DeliveryStatus): OrderAction | null {
  if (["PICKED_UP", "ORDER_COLLECTED", "IN_TRANSIT", "INPROGRESS", "OUT_FOR_DELIVERY"].includes(status)) return "DISPATCH";
  if (status === "DELIVERED" || status === "COMPLETED") return "COMPLETE";
  if (["FAILED", "FAILED_PICKUP", "FAILED_DELIVERY", "RETURNED"].includes(status)) return "FAIL_DELIVERY";
  return null;
}

/**
 * Executes an atomic status transition on a delivery record:
 * 1. Validates the transition state machine
 * 2. Updates the delivery in the database
 * 3. Synchronizes any connected CustomerOrder status
 * 4. Logs a DeliveryTracking event for tracking history
 * 5. If proof provided and transitioning to DELIVERED/COMPLETED, records DeliveryProof
 */
export async function transitionDeliveryStatus(payload: StatusTransitionPayload) {
  const nextStatus = (payload.nextStatus || payload.targetStatus) as DeliveryStatus;
  if (!nextStatus) {
    throw new Error("Target status is required for transition");
  }

  const {
    deliveryId,
    actorId,
    actorName,
    note,
    lat,
    lng,
    locationName,
    failureReason,
  } = payload;

  const signatureUrl = payload.signatureUrl || payload.proof?.signatureUrl;
  const imageUrl = payload.imageUrl || payload.proof?.imageUrl;
  const otpCode = payload.otpCode || payload.proof?.otpCode;
  const recipientName = payload.recipientName || payload.proof?.recipientName;
  const recipientPhone = payload.recipientPhone || payload.proof?.recipientPhone;

  const currentDelivery = await prisma.delivery.findUnique({
    where: { id: deliveryId },
    include: {
      CustomerOrders: { include: { Company: { select: { category: true, variant: true } } } },
      company: { select: { id: true, name: true, slug: true, category: true, variant: true, currency: true } },
      stops: true,
      proofs: true,
    },
  });

  if (!currentDelivery) {
    throw new Error(`Delivery not found: ${deliveryId}`);
  }

  // Enforce state machine transitions (allow explicit admin override only when flagged)
  if (!payload.forceOverride && !isValidTransition(currentDelivery.status, nextStatus)) {
    throw new Error(
      `Invalid delivery status transition from ${currentDelivery.status} to ${nextStatus}`
    );
  }

  const shipment = isShipment(currentDelivery, currentDelivery.company);
  // A second tap on the same button must not record a second handover or tell the customer twice.
  if (shipment && currentDelivery.status === nextStatus && !["DRIVER_ASSIGNED", "ASSIGNED"].includes(nextStatus)) {
    return currentDelivery;
  }

  // Enforce Proof of Delivery on completion/delivery (unless returning or already has proof)
  const isCompletionTransition = nextStatus === "DELIVERED" || nextStatus === "COMPLETED";
  const isFromReturn = currentDelivery.status === "RETURNED" || currentDelivery.status === "DELIVERED";
  if (
    isCompletionTransition &&
    !isFromReturn &&
    !payload.skipProofCheck &&
    !payload.forceOverride
  ) {
    const hasIncomingProof = Boolean(signatureUrl || imageUrl || otpCode || recipientName);
    const waitingForPin = currentDelivery.proofs.some((p) => p.otpCode && p.notes === PIN_PENDING);
    if (payload.requirePin && waitingForPin) {
      throw new Error("Proof of delivery: ask the recipient for the handover PIN to complete this delivery");
    }
    const hasExistingProof = payload.requirePin ? currentDelivery.proofs.some((p) => isRealProof(p)) : currentDelivery.proofs.length > 0;
    if (!hasIncomingProof && !hasExistingProof) {
      throw new Error(
        `Proof of delivery (signature, photo, OTP, or recipient name) is required to mark delivery as ${nextStatus}`
      );
    }
  }

  // Restaurant orders have their own lifecycle, which also tells the customer and keeps the history.
  const restaurantOrders = currentDelivery.CustomerOrders.filter((o) => isRestaurantCompany(o.Company));
  const otherOrderIds = currentDelivery.CustomerOrders.filter((o) => !isRestaurantCompany(o.Company)).map((o) => o.id);

  // Execute in Prisma Transaction for absolute data integrity
  const updatedDelivery = await retryOnConflict(() => prisma.$transaction(async (tx) => {
    // 1. Update Delivery Record
    const updateData: any = {
      status: nextStatus,
    };
    // Someone else may have moved it since it was read above.
    const latest = await tx.delivery.findUnique({ where: { id: deliveryId }, select: { status: true } });
    if (latest && latest.status !== currentDelivery.status && !payload.forceOverride && !isValidTransition(latest.status, nextStatus)) {
      throw new Error(`Invalid delivery status transition from ${latest.status} to ${nextStatus}`);
    }

    // A shipment's own notes hold what the customer wrote. Its history is in the tracking events.
    if (note && !shipment) updateData.notes = note;
    if (nextStatus === "COMPLETED" || nextStatus === "DELIVERED") {
      // Only mark PENDING or ARRIVED stops as DELIVERED; preserve FAILED/SKIPPED stops
      await tx.deliveryStop.updateMany({
        where: {
          deliveryId,
          status: { in: ["PENDING", "ARRIVED"] },
        },
        data: {
          status: "DELIVERED",
          deliveredAt: new Date(),
        },
      });
    }

    const updatedDelivery = await tx.delivery.update({
      where: { id: deliveryId },
      data: updateData,
    });

    if (shipment && currentDelivery.status !== nextStatus) {
      const detail = failureReason ? reasonLabel(failureReason) : payload.customerNote;
      const queued = queueShipmentUpdate(updatedDelivery, nextStatus, currentDelivery.company, detail);
      if (Object.keys(queued).length > 0) await tx.delivery.update({ where: { id: deliveryId }, data: queued });
      if (nextStatus === "CANCELLED" && otherOrderIds.length > 0) {
        await tx.invoice.updateMany({
          where: { orderId: { in: otherOrderIds }, companyId: currentDelivery.companyId, status: { notIn: ["PAID", "CANCELLED"] } },
          data: { status: "CANCELLED", amountDue: 0 },
        });
      }
    }

    // 2. Synchronize connected CustomerOrders
    if (otherOrderIds.length > 0) {
      const mapped = ORDER_STATE_FOR[nextStatus];
      if (mapped) {
        await tx.customerOrder.updateMany({
          where: { id: { in: otherOrderIds } },
          data: {
            deliveryStatus: mapped.deliveryStatus,
            status: mapped.status as any,
          },
        });
      }
    }

    // 3. Record Audit Timeline / Tracking Event
    await tx.deliveryTracking.create({
      data: {
        deliveryId,
        riderId: actorId || currentDelivery.riderId || null,
        lat: lat || 0,
        lng: lng || 0,
        status: nextStatus,
        locationName: locationName || (nextStatus === 'DELIVERED' ? currentDelivery.deliveryAddress : currentDelivery.pickupAddress) || 'En Route',
        note: note || (failureReason ? `Failure Reason: ${failureReason}` : `Status transitioned to ${nextStatus}`),
        recordedAt: new Date(),
      },
    });

    // 4. Record Proof of Delivery if provided
    if (signatureUrl || imageUrl || otpCode || recipientName) {
      await tx.deliveryProof.create({
        data: {
          deliveryId,
          type: signatureUrl ? 'SIGNATURE' : imageUrl ? 'PHOTO' : 'OTP',
          signatureUrl: signatureUrl || null,
          imageUrl: imageUrl || null,
          otpCode: otpCode || null,
          recipientName: recipientName || currentDelivery.customerName || 'Authorized Recipient',
          recipientPhone: recipientPhone || currentDelivery.customerContact || null,
          notes: note || null,
          lat: lat || null,
          lng: lng || null,
        },
      });
    }

    // 5. Record Exception if failure
    if (nextStatus === 'FAILED' || nextStatus === 'FAILED_PICKUP' || nextStatus === 'FAILED_DELIVERY') {
      await tx.deliveryException.create({
        data: {
          deliveryId,
          reason: failureReason || note || 'Delivery attempt unsuccessful',
          notes: `Reported by ${actorName || 'Courier'}. Location: ${locationName || 'N/A'}`,
        },
      });
    }

    return updatedDelivery;
  }, { maxWait: 10_000, timeout: 20_000 }));

  const orderAction = restaurantActionFor(nextStatus);
  if (orderAction && restaurantOrders.length > 0) {
    const code = await prisma.deliveryProof.findFirst({ where: { deliveryId, otpCode: { not: null } }, select: { otpCode: true }, orderBy: { createdAt: "asc" } });
    const rider = currentDelivery.riderName ? `Your rider is ${currentDelivery.riderName}.` : "";
    for (const order of restaurantOrders) {
      await transitionRestaurantOrder({
        companyId: order.companyId!,
        orderId: order.id,
        action: orderAction,
        actor: { id: actorId, name: actorName || "Courier", role: payload.actorRole || "COURIER" },
        reason: failureReason || note || "Delivery unsuccessful",
        customerNote: orderAction === "DISPATCH" ? `${rider}${code?.otpCode ? ` Give them code ${code.otpCode} when they arrive.` : ""}`.trim() : undefined,
      }).catch((e) => console.warn("[delivery] Restaurant order not updated:", e?.message || e));
    }
  }

  if (shipment && currentDelivery.status !== nextStatus) {
    sendSoon(deliveryId);
    const notice = teamNoticeFor(nextStatus, updatedDelivery, actorName || "A driver", failureReason || payload.customerNote);
    if (notice) {
      const paid = nextStatus === "CANCELLED" && currentDelivery.CustomerOrders.some((o) => o.paymentStatus === "COMPLETED");
      void notifyShipmentTeam(updatedDelivery, currentDelivery.company, {
        ...notice,
        message: paid ? `${notice.message} It was already paid, so the customer is owed a refund.` : notice.message,
        key: `${nextStatus}-${Date.now()}`,
        exceptUserId: actorId,
      });
    }
  }

  await invalidateLogisticsDashboardCache(currentDelivery.companyId);
  return updatedDelivery;
}
