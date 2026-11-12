/**
 * lib/dispatch/autoDispatchHelper.ts
 *
 * Automated Ghuba Rider Dispatch Trigger for SalesmanPro E-Commerce Orders.
 * When an order is paid or marked READY_FOR_PICKUP and the store has enabled
 * auto-dispatch, this helper broadcasts the request to nearby couriers without manual input.
 */

import prisma from "@/server/db/prismadb";
import { DispatchEngine } from "@/lib/dispatch/dispatchEngine";

export async function triggerAutoDispatchIfEnabled(orderId: string, companyId: string) {
  try {
    // 1. Check Store Delivery Configuration
    const config = await prisma.storeDeliveryConfig.findUnique({
      where: { companyId },
    });

    if (!config || !config.onDemandDeliveryEnabled || !config.autoDispatchEnabled) {
      return { triggered: false, reason: "Auto-dispatch disabled for store" };
    }

    // 2. Fetch the Customer Order
    const order = await prisma.customerOrder.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: {
            marketplaceListing: { select: { name: true, locationName: true } },
            product: { select: { name: true } },
          },
        },
      },
    });

    if (!order) {
      return { triggered: false, reason: "Order not found" };
    }

    // Check if already dispatched or assigned
    if (order.deliveryId) {
      return { triggered: false, reason: "Order already has an assigned delivery" };
    }

    const existingRequest = await prisma.deliveryRequest.findFirst({
      where: { orderId, status: { notIn: ["CANCELLED", "EXPIRED"] } },
    });

    if (existingRequest) {
      return { triggered: false, reason: "Delivery request already active for this order" };
    }

    // 3. Resolve pickup and dropoff coordinates
    const shipping: any = order.shippingAddress || {};
    const dropoffAddress = shipping.display_name || order.name || "Customer Destination";
    const dropoffLat = Number(shipping.lat || -1.292066);
    const dropoffLng = Number(shipping.lng || 36.821946);

    // Store pickup coordinates
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, address: true, geoLocation: true, contactPhone: true },
    });

    const geo: any = company?.geoLocation;
    const pickupLat = geo?.lat ? Number(geo.lat) : -1.286389;
    const pickupLng = geo?.lng ? Number(geo.lng) : 36.817223;
    const pickupAddress = company?.address || "Store Central Hub";

    const parcelDescription =
      order.items
        .map((i) => i.marketplaceListing?.name || i.product?.name || "Item")
        .slice(0, 5)
        .join(", ") || "Customer Order Delivery";

    // 4. Create the on-demand delivery request via DispatchEngine
    const result = await DispatchEngine.createDeliveryRequest({
      companyId,
      orderId: order.id,
      pickupAddress,
      pickupLat,
      pickupLng,
      pickupContactName: company?.name || "Store Dispatch",
      pickupContactPhone: company?.contactPhone || "",
      dropoffAddress,
      dropoffLat,
      dropoffLng,
      dropoffContactName: order.name || "Customer",
      dropoffContactPhone: order.phone || "",
      packageDescription: parcelDescription,
      offeredRiderFee: config.defaultOfferedFee || 250,
      biddingEnabled: config.biddingAllowed,
      vehicleTypeRequired: config.allowedVehicleTypes?.[0] || "MOTORBIKE",
      paymentType: "GHUBA_ESCROW",
      dispatchRadiusKm: config.maxDeliveryRadiusKm || 20,
    });

    // 5. Update order deliveryStatus to Searching
    await prisma.customerOrder.update({
      where: { id: order.id },
      data: {
        deliveryStatus: "Searching for Rider",
      },
    });

    return {
      triggered: true,
      requestId: result.request.id,
      trackingNumber: result.request.trackingNumber,
    };
  } catch (error: any) {
    console.error("[AUTO_DISPATCH_TRIGGER_ERROR]", error);
    return { triggered: false, error: error.message };
  }
}

