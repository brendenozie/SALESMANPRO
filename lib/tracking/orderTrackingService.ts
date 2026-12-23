import prisma from "@/server/db/prismadb";
import { awaitsPayment, getOrderStage, isDeliveryOrder, isPaid as isOrderPaid } from "@/lib/restaurant/orderLifecycle";
import { isRestaurantCompany } from "@/lib/restaurant/orderPolicies";
import { maskAddress, maskEmail, maskName, maskPhone, maySeeOrder, ordersOf, type OrderViewer } from "@/lib/orders/orderViewer";

const clock = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

/** A meal's progress, in the customer's words. Only a delivery has a rider. */
function restaurantSteps(order: any, riderName?: string | null): { steps: TrackingTimelineStep[]; label: string; done: boolean } {
  const stage = getOrderStage(order);
  const paid = isOrderPaid(order);
  const delivery = isDeliveryOrder(order);
  const dineIn = !delivery && String(order.serviceMode).toUpperCase() === "DINE_IN";
  const at = (state: string) => clock((Array.isArray(order.orderAudits) ? order.orderAudits : []).filter((a: any) => a?.newState === state).at(-1)?.timestamp);
  const payment = paid
    ? "Paid"
    : awaitsPayment(order)
      ? "Waiting for your payment"
      : delivery ? "Pay the rider when it arrives" : "Pay at the restaurant";
  const list: Array<[string, string, string, string | null]> = [
    ["PENDING", "Order placed", payment, clock(order.createdAt)],
    ["CONFIRMED", "Accepted", order.estimatedPrepTime ? `Ready in about ${order.estimatedPrepTime}` : "The restaurant has accepted your order", at("CONFIRMED")],
    ["PREPARING", "In the kitchen", "Your food is being prepared", at("PREPARING")],
    ["READY", delivery ? "Ready for the rider" : dineIn ? "Ready to serve" : "Ready to collect", delivery ? "Waiting for a rider" : dineIn ? "On its way to your table" : "Come to the counter with your order number", clock(order.readyForPickupAt)],
    ...(delivery ? ([["DISPATCHED", "On the way", riderName ? `${riderName} is bringing it` : "A rider has your order", at("DISPATCHED")]] as any) : []),
    ["COMPLETED", delivery ? "Delivered" : dineIn ? "Served" : "Collected", "Enjoy your meal!", at("COMPLETED")],
  ];
  if (stage === "CANCELLED" || stage === "REJECTED") {
    return {
      done: false,
      label: stage === "REJECTED" ? "Not accepted" : "Cancelled",
      steps: [
        { title: "Order placed", description: payment, completed: true, current: false, date: clock(order.createdAt) },
        { title: stage === "REJECTED" ? "Not accepted" : "Cancelled", description: `${order.storeDeclineReason || "This order was cancelled."}${paid ? " The restaurant will refund you." : ""}`, completed: true, current: true, date: at(stage) },
      ],
    };
  }
  const position = stage === "PENDING_PAYMENT" ? 0 : stage === "DELIVERY_FAILED" ? list.findIndex((s) => s[0] === "DISPATCHED") : list.findIndex((s) => s[0] === stage);
  const steps = list.map(([, title, description, date], i) => ({ title, description: i <= position ? description : "", completed: i <= position, current: i === position, date: i <= position ? date : null }));
  if (stage === "DELIVERY_FAILED") Object.assign(steps[position], { title: "Delivery did not succeed", description: "The restaurant will contact you" });
  return { steps, done: stage === "COMPLETED", label: stage === "PENDING_PAYMENT" ? "Waiting for payment" : steps[position]?.title || "Order placed" };
}

const isValidObjectId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

export interface TrackingEnrichedItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  totalPrice: number;
  image?: string | null;
  selectedOptions?: any;
}

export interface TrackingTimelineStep {
  title: string;
  description: string;
  completed: boolean;
  current: boolean;
  date?: string | null;
}

export interface TrackingRiderInfo {
  id: string;
  name: string;
  phone?: string | null;
  image?: string | null;
  rating?: number;
  vehicle?: string | null;
  plateNumber?: string | null;
  vehicleType?: string | null;
  currentLat?: number | null;
  currentLng?: number | null;
  lastUpdate?: string | null;
}

export interface TrackingEscrowFinancials {
  paymentType: string;
  escrowStatus: string;
  escrowAmount: number;
  platformFeePercent?: number;
  offeredFee?: number;
  isEscrowSecured: boolean;
}

export interface TrackingResultData {
  orderId: string;
  trackingNumber: string;
  orderNumber?: string;
  status: string;
  paymentStatus: string;
  paymentOption?: string | null;
  paymentMethod?: string | null;
  deliveryStatus: string;
  shippingMethod: string;
  shippingAddress?: any;
  deliveryInstructions?: string | null;
  createdAt: string;
  estimatedDelivery?: string | null;
  deliveredAt?: string | null;
  handoverOtp?: string | null;
  /** False for a visitor who only has the tracking number: contact details and the handover code are left out. */
  isOwner?: boolean;
  /** Set for restaurant orders, which show kitchen progress instead of parcel steps. */
  restaurant?: { stage: string; paid: boolean } | null;
  customer?: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  pricing: {
    subtotal: number;
    discount: number;
    shipping: number;
    tax: number;
    total: number;
  };
  items: TrackingEnrichedItem[];
  store: {
    name: string;
    slug?: string | null;
    phone?: string | null;
    email?: string | null;
    logoUrl?: string | null;
    address?: string | null;
  };
  steps: TrackingTimelineStep[];
  rider?: TrackingRiderInfo | null;
  escrow?: TrackingEscrowFinancials | null;
  coordinates?: {
    pickup?: { lat: number; lng: number; address?: string };
    dropoff?: { lat: number; lng: number; address?: string };
    rider?: { lat: number; lng: number };
  } | null;
}

export interface CustomerOrderSummary {
  id: string;
  trackingNumber: string;
  status: string;
  paymentStatus: string;
  total: number;
  itemCount: number;
  createdAt: string;
  storeName: string;
  storeSlug?: string | null;
}

export async function resolveOrderTracking(
  query: string,
  storeSlug?: string | null,
  viewer?: OrderViewer | null,
): Promise<{
  success: boolean;
  data?: TrackingResultData;
  multipleOrders?: CustomerOrderSummary[];
  error?: string;
}> {
  const trimmed = (query || "").trim();
  if (!trimmed) {
    return { success: false, error: "Tracking number, order number, or phone/email is required." };
  }

  // Strip leading '#' or whitespace often typed by users (e.g. #ORD-123 or #TRK-123)
  const clean = trimmed.replace(/^#+/, "").trim();
  const isEmail = clean.includes("@");
  const isPhone = !isEmail && /^[\d\s+\-()]{7,20}$/.test(clean);
  const cleanDigits = clean.replace(/\D/g, "");

  // Resolve store company ID if storeSlug provided
  let storeCompanyId: string | null = null;
  if (storeSlug) {
    const store = await prisma.company.findFirst({
      where: {
        OR: [
          { slug: { equals: storeSlug, mode: "insensitive" } },
          isValidObjectId(storeSlug) ? { id: storeSlug } : undefined,
        ].filter(Boolean) as any,
      },
      select: { id: true },
    });
    if (store) storeCompanyId = store.id;
  }

  // --------------------------------------------------------------------------
  // PATH A: Customer Email or Phone Search
  // --------------------------------------------------------------------------
  if (isEmail || (isPhone && cleanDigits.length >= 9)) {
    // A phone number or email proves nothing about who is asking.
    if (!viewer) {
      return { success: false, error: "Enter your tracking number, or sign in to find your orders by phone or email." };
    }
    const matchingOrders = await prisma.customerOrder.findMany({
      where: {
        OR: [
          isEmail ? { email: { equals: clean, mode: "insensitive" } } : undefined,
          isPhone
            ? {
                OR: [
                  { phone: { contains: cleanDigits.slice(-9) } },
                  { mpesaPhone: { contains: cleanDigits.slice(-9) } },
                ],
              }
            : undefined,
        ].filter(Boolean) as any,
        ...(viewer.isPlatformStaff ? {} : { AND: [ordersOf(viewer)] }),
        ...(storeCompanyId ? { companyId: storeCompanyId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        items: { select: { id: true, quantity: true, price: true } },
        Company: { select: { name: true, slug: true } },
      },
    });

    if (matchingOrders.length === 0) {
      return {
        success: false,
        error: `You have no orders matching ${isEmail ? "email" : "phone"} "${clean}".`,
      };
    }

    if (matchingOrders.length === 1) {
      // If single order, return its full tracking view directly
      return fetchFullOrderTracking(matchingOrders[0].id, null, viewer);
    }

    // Multiple orders found - return list of summaries so user can select
    return {
      success: true,
      multipleOrders: matchingOrders.map((ord) => ({
        id: ord.id,
        trackingNumber: ord.trackingNumber || ord.id.slice(-8).toUpperCase(),
        status: ord.status,
        paymentStatus: ord.paymentStatus,
        total: ord.totalFinalPrice || ord.totalPrice || 0,
        itemCount: ord.items?.reduce((sum, it) => sum + (it.quantity || 1), 0) || 0,
        createdAt: ord.createdAt.toISOString(),
        storeName: ord.Company?.name || "Store",
        storeSlug: ord.Company?.slug || null,
      })),
    };
  }

  // --------------------------------------------------------------------------
  // PATH B: Exact Tracking / Order Identifier Search
  // --------------------------------------------------------------------------
  return fetchFullOrderTracking(clean, storeCompanyId, viewer);
}

/** The tracking number is on the parcel, so it shows progress and not the buyer's details. */
function forViewer(data: TrackingResultData, isOwner: boolean): TrackingResultData {
  if (isOwner) return { ...data, isOwner };
  const address = data.shippingAddress;
  const area = maskAddress(typeof address === "string" ? address : address?.display_name || address?.address || address?.street);
  return {
    ...data,
    isOwner,
    customer: { name: maskName(data.customer?.name), phone: maskPhone(data.customer?.phone), email: maskEmail(data.customer?.email) },
    shippingAddress: area ? { display_name: area } : null,
    deliveryInstructions: null,
    handoverOtp: null,
    coordinates: data.coordinates ? { pickup: data.coordinates.pickup, rider: data.coordinates.rider } : data.coordinates,
  };
}

async function fetchFullOrderTracking(
  cleanQuery: string,
  storeCompanyId?: string | null,
  viewer?: OrderViewer | null,
): Promise<{
  success: boolean;
  data?: TrackingResultData;
  error?: string;
}> {
  const isObjectId = isValidObjectId(cleanQuery);
  const orderIdentifierFilter = [
    { trackingNumber: { equals: cleanQuery, mode: "insensitive" } },
    { transactionReference: { equals: cleanQuery, mode: "insensitive" } },
    { externalReference: { equals: cleanQuery, mode: "insensitive" } },
    { transactionId: { equals: cleanQuery, mode: "insensitive" } },
    // The rider's reference, sent in dispatch messages
    { Delivery: { is: { trackingNumber: cleanQuery.toUpperCase() } } },
    isObjectId ? { id: cleanQuery } : undefined,
  ].filter(Boolean) as any;

  const queryCustomerOrder = async (whereClause: any) => {
    return prisma.customerOrder.findFirst({
      where: whereClause,
      include: {
        items: true,
        Company: {
          select: {
            id: true,
            name: true,
            slug: true,
            contactEmail: true,
            contactPhone: true,
            logoUrl: true,
            bannerUrl: true,
            address: true,
            category: true,
            variant: true,
          },
        },
        deliveryRequests: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            assignment: {
              include: {
                riderProfile: {
                  select: {
                    id: true,
                    fullName: true,
                    phone: true,
                    currentLat: true,
                    currentLng: true,
                    rating: true,
                    vehicles: {
                      take: 1,
                      select: {
                        make: true,
                        model: true,
                        plateNumber: true,
                        vehicleType: true,
                        color: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        Delivery: {
          include: {
            rider: { select: { id: true, name: true, phone: true, image: true } },
            vehicle: { select: { registration: true, model: true, type: true } },
            tracking: { orderBy: { recordedAt: "desc" }, take: 10 },
            proofs: { orderBy: { createdAt: "desc" }, take: 1 },
          },
        },
      },
    });
  };

  // 1. Try finding in CustomerOrder (scoped to storeCompanyId if provided)
  let order = await queryCustomerOrder({
    OR: orderIdentifierFilter,
    ...(storeCompanyId ? { companyId: storeCompanyId } : {}),
  });

  // 1b. Fallback: If not found and storeCompanyId was provided, search globally across all stores.
  // This allows customers tracking marketplace orders (e.g. Ghuba Marketplace items fulfilled by
  // partner vendors) to track their packages regardless of which store domain or slug is active.
  if (!order && storeCompanyId) {
    order = await queryCustomerOrder({
      OR: orderIdentifierFilter,
    });
  }

  // 2. If not found in CustomerOrder, try finding in DeliveryRequest directly
  if (!order) {
    const delReqFilter = [
      { trackingNumber: { equals: cleanQuery, mode: "insensitive" } },
      { orderReference: { equals: cleanQuery, mode: "insensitive" } },
      isObjectId ? { id: cleanQuery } : undefined,
    ].filter(Boolean) as any;

    const queryDeliveryRequest = async (whereClause: any) => {
      return prisma.deliveryRequest.findFirst({
        where: whereClause,
        include: {
          company: {
            select: {
              id: true,
              name: true,
              slug: true,
              contactEmail: true,
              contactPhone: true,
              logoUrl: true,
              bannerUrl: true,
              address: true,
            },
          },
          order: {
            include: { items: true },
          },
          assignment: {
            include: {
              riderProfile: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  currentLat: true,
                  currentLng: true,
                  rating: true,
                  vehicles: {
                    take: 1,
                    select: {
                      make: true,
                      model: true,
                      plateNumber: true,
                      vehicleType: true,
                      color: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
    };

    let delReq = await queryDeliveryRequest({
      OR: delReqFilter,
      ...(storeCompanyId ? { companyId: storeCompanyId } : {}),
    });

    if (!delReq && storeCompanyId) {
      delReq = await queryDeliveryRequest({
        OR: delReqFilter,
      });
    }

    if (!delReq) {
      return {
        success: false,
        error: `No package or order found matching "${cleanQuery}". Please double check your tracking code or order number.`,
      };
    }

    // Build tracking view directly from DeliveryRequest
    return {
      success: true,
      data: forViewer(formatDeliveryRequestTracking(delReq), maySeeOrder(delReq.order, viewer)),
    };
  }

  // 3. Enrich items with product titles and images
  const listingIds = order.items
    .map((i) => i.marketplaceListingId)
    .filter(Boolean) as string[];

  const listings = listingIds.length
    ? await prisma.marketplaceListings.findMany({
        where: { id: { in: listingIds } },
        select: { id: true, name: true, images: true, sellingPrice: true },
      })
    : [];

  const listingMap = new Map<string, { id: string; name: string; images?: string[]; sellingPrice?: number }>(
    listings.map((l: any) => [l.id, l]),
  );

  const enrichedItems: TrackingEnrichedItem[] = order.items.map((item) => {
    const listing = item.marketplaceListingId ? listingMap.get(item.marketplaceListingId) : null;
    const firstImage = listing?.images?.[0];
    return {
      id: item.id,
      name: listing?.name || "Store Item",
      quantity: item.quantity,
      price: item.price,
      totalPrice: item.totalPrice ?? (item.price * (item.quantity || 1)),
      image: typeof firstImage === "string" ? firstImage : null,
      selectedOptions: item.selectedOptions,
    };
  });

  // 4. Resolve delivery/rider details (from DeliveryRequest or fleet Delivery)
  const activeDeliveryReq = order.deliveryRequests?.[0] || null;
  const activeFleetDelivery = order.Delivery || null;

  let riderInfo: TrackingRiderInfo | null = null;
  let escrowInfo: TrackingEscrowFinancials | null = null;
  let coordinatesInfo: TrackingResultData["coordinates"] = null;

  if (activeDeliveryReq) {
    const assignment = activeDeliveryReq.assignment;
    const assignedRider = assignment?.riderProfile;
    const vehicle = assignedRider?.vehicles?.[0];

    if (assignedRider) {
      riderInfo = {
        id: assignedRider.id,
        name: assignedRider.fullName,
        phone: ["RIDER_ASSIGNED", "RIDER_EN_ROUTE_TO_PICKUP", "ORDER_COLLECTED", "IN_TRANSIT", "ARRIVED_AT_DROPOFF"].includes(
          activeDeliveryReq.status
        )
          ? assignedRider.phone
          : null,
        rating: assignedRider.rating || 5.0,
        vehicle: vehicle ? `${vehicle.make} ${vehicle.model}` : "Motorbike",
        plateNumber: vehicle?.plateNumber || null,
        vehicleType: vehicle?.vehicleType || "MOTORBIKE",
        currentLat: assignedRider.currentLat,
        currentLng: assignedRider.currentLng,
      };
    }

    escrowInfo = {
      paymentType: activeDeliveryReq.paymentType || "GHUBA_ESCROW",
      escrowStatus: activeDeliveryReq.escrowStatus || "DEPOSITED",
      escrowAmount: activeDeliveryReq.escrowAmount || activeDeliveryReq.offeredRiderFee,
      platformFeePercent: activeDeliveryReq.transactionFeePercent || 4.0,
      offeredFee: activeDeliveryReq.offeredRiderFee,
      isEscrowSecured: activeDeliveryReq.paymentType === "GHUBA_ESCROW" && activeDeliveryReq.escrowStatus === "DEPOSITED",
    };

    coordinatesInfo = {
      pickup: {
        lat: activeDeliveryReq.pickupLat,
        lng: activeDeliveryReq.pickupLng,
        address: activeDeliveryReq.pickupAddress,
      },
      dropoff: {
        lat: activeDeliveryReq.dropoffLat,
        lng: activeDeliveryReq.dropoffLng,
        address: activeDeliveryReq.dropoffAddress,
      },
      rider:
        assignedRider?.currentLat && assignedRider?.currentLng
          ? { lat: assignedRider.currentLat, lng: assignedRider.currentLng }
          : undefined,
    };
  } else if (activeFleetDelivery) {
    if (activeFleetDelivery.rider) {
      riderInfo = {
        id: activeFleetDelivery.rider.id,
        name: activeFleetDelivery.rider.name || "Store Driver",
        phone: activeFleetDelivery.rider.phone,
        image: activeFleetDelivery.rider.image,
        vehicle: activeFleetDelivery.vehicle?.model || null,
        plateNumber: activeFleetDelivery.vehicle?.registration || null,
        vehicleType: activeFleetDelivery.vehicle?.type || null,
      };
    }
  }

  let handoverOtp: string | null = null;
  const linkedDeliveryId = activeDeliveryReq?.deliveryId || activeFleetDelivery?.id || order.deliveryId;
  if (linkedDeliveryId) {
    const otpProof = await prisma.deliveryProof.findFirst({
      where: { deliveryId: linkedDeliveryId, otpCode: { not: null } },
      select: { otpCode: true },
    });
    if (otpProof?.otpCode) {
      handoverOtp = otpProof.otpCode;
    }
  }

  // 5. Construct lifecycle milestone steps
  const isPaid = Boolean(
    order.paymentStatus === "COMPLETED" ||
    order.status === "PAID" ||
    order.paymentOption === "cash" ||
    order.paymentOption === "cod" ||
    escrowInfo?.isEscrowSecured
  );
  const meal = isRestaurantCompany(order.Company) ? restaurantSteps(order, riderInfo?.name) : null;

  const reqStatus = activeDeliveryReq?.status;
  const isRiderAssigned = Boolean(
    reqStatus &&
    reqStatus !== "SEARCHING_FOR_RIDER" &&
    reqStatus !== "OFFERED" &&
    reqStatus !== "CANCELLED"
  );
  const isInTransit = Boolean(
    reqStatus === "ORDER_COLLECTED" ||
    reqStatus === "IN_TRANSIT" ||
    reqStatus === "ARRIVED_AT_DROPOFF" ||
    order.deliveryStatus?.toLowerCase().includes("transit")
  );
  const isDelivered = Boolean(
    reqStatus === "DELIVERED" ||
    order.status === "COMPLETED" ||
    order.deliveryStatus?.toLowerCase().includes("delivered")
  );

  const steps: TrackingTimelineStep[] = meal ? meal.steps : [
    {
      title: "Order Placed",
      description: `Order received on ${order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "recently"}`,
      completed: true,
      current: !isPaid && !isRiderAssigned && !isDelivered,
      date: order.createdAt.toISOString(),
    },
    {
      title: isPaid ? (escrowInfo?.isEscrowSecured ? "Escrow Payment Secured" : "Payment Confirmed") : "Payment Pending",
      description: isPaid
        ? escrowInfo?.isEscrowSecured
          ? `Deposit of KES ${escrowInfo.escrowAmount.toLocaleString()} secured in Ghuba Escrow`
          : `Paid via ${order.paymentMethod || order.paymentOption || "Gateway"}`
        : `Awaiting payment via ${order.paymentOption || "M-Pesa / Card"}`,
      completed: isPaid,
      current: isPaid && !isRiderAssigned && !isInTransit && !isDelivered,
      date: order.transactionDate ? order.transactionDate.toISOString() : null,
    },
    {
      title: isRiderAssigned ? "Rider Dispatched" : "Processing & Fulfillment",
      description: isRiderAssigned
        ? riderInfo
          ? `${riderInfo.name} assigned (${riderInfo.vehicle || "Motorbike"} • ${riderInfo.plateNumber || "Pending"})`
          : "Rider assigned and en route to store"
        : isPaid
        ? "Store is preparing your order"
        : "Will process upon payment confirmation",
      completed: isRiderAssigned || isInTransit || isDelivered,
      current: isRiderAssigned && !isInTransit && !isDelivered,
      date: null,
    },
    {
      title: "In Transit to Customer",
      description: isInTransit
        ? "Package picked up and on route to delivery destination"
        : "Awaiting pickup from store",
      completed: isInTransit || isDelivered,
      current: isInTransit && !isDelivered,
      date: null,
    },
    {
      title: "Delivered",
      description: isDelivered ? "Package successfully handed over to recipient" : "Pending arrival",
      completed: isDelivered,
      current: isDelivered,
      date: order.deliveryDate ? order.deliveryDate.toISOString() : null,
    },
  ];

  const primaryTrackingNumber =
    order.trackingNumber ||
    activeDeliveryReq?.trackingNumber ||
    activeFleetDelivery?.trackingNumber ||
    order.id.slice(-8).toUpperCase();

  return {
    success: true,
    data: forViewer({
      orderId: order.id,
      trackingNumber: primaryTrackingNumber,
      orderNumber: order.id.slice(-6).toUpperCase(),
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentOption: order.paymentOption,
      paymentMethod: order.paymentMethod,
      deliveryStatus: meal ? meal.label : activeDeliveryReq ? activeDeliveryReq.status.replace(/_/g, " ") : order.deliveryStatus || (isPaid ? "Processing" : "Pending Payment"),
      shippingMethod: meal
        ? isDeliveryOrder(order) ? "Delivery" : order.tableNumber ? `Table ${order.tableNumber}` : "Takeaway"
        : order.shippingMethod || (activeDeliveryReq ? "Ghuba On-Demand Express" : "Standard Delivery"),
      shippingAddress: order.shippingAddress || (activeDeliveryReq ? { display_name: activeDeliveryReq.dropoffAddress } : null),
      deliveryInstructions: order.deliveryInstructions || activeDeliveryReq?.dropoffInstructions || null,
      createdAt: order.createdAt.toISOString(),
      restaurant: meal ? { stage: getOrderStage(order), paid: isOrderPaid(order) } : null,
      estimatedDelivery: meal
        ? order.estimatedArrival && !meal.done ? order.estimatedArrival.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" }) : null
        : order.estimatedArrival
        ? order.estimatedArrival.toLocaleDateString()
        : new Date(new Date(order.createdAt).getTime() + 2 * 24 * 60 * 60 * 1000).toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
          }),
      deliveredAt: isDelivered ? (order.deliveryDate ? order.deliveryDate.toISOString() : new Date().toISOString()) : null,
      pricing: {
        subtotal: order.totalPrice || 0,
        discount: order.totalDiscount || 0,
        shipping: order.totalShipping || (activeDeliveryReq?.customerDeliveryCharge ?? 0),
        tax: order.totalTax || 0,
        total: order.totalFinalPrice || order.totalPrice || 0,
      },
      customer: {
        name: order.name || null,
        phone: order.phone || order.mpesaPhone || null,
        email: order.email || null,
      },
      handoverOtp,
      items: enrichedItems,
      store: {
        name: order.Company?.name || "SalesmanPro Store",
        slug: order.Company?.slug || null,
        phone: order.Company?.contactPhone || null,
        email: order.Company?.contactEmail || null,
        logoUrl: order.Company?.logoUrl || null,
        address: order.Company?.address || null,
      },
      steps,
      rider: riderInfo,
      escrow: escrowInfo,
      coordinates: coordinatesInfo,
    }, maySeeOrder(order, viewer)),
  };
}

function formatDeliveryRequestTracking(delReq: any): TrackingResultData {
  const assignment = delReq.assignment;
  const rider = assignment?.riderProfile;
  const vehicle = rider?.vehicles?.[0];

  const riderInfo: TrackingRiderInfo | null = rider
    ? {
        id: rider.id,
        name: rider.fullName,
        phone: ["RIDER_ASSIGNED", "RIDER_EN_ROUTE_TO_PICKUP", "ORDER_COLLECTED", "IN_TRANSIT", "ARRIVED_AT_DROPOFF"].includes(
          delReq.status
        )
          ? rider.phone
          : null,
        rating: rider.rating || 5.0,
        vehicle: vehicle ? `${vehicle.make} ${vehicle.model}` : "Motorbike",
        plateNumber: vehicle?.plateNumber || null,
        vehicleType: vehicle?.vehicleType || "MOTORBIKE",
        currentLat: rider.currentLat,
        currentLng: rider.currentLng,
      }
    : null;

  const isEscrow = delReq.paymentType === "GHUBA_ESCROW";
  const isDelivered = delReq.status === "DELIVERED";
  const isInTransit = ["ORDER_COLLECTED", "IN_TRANSIT", "ARRIVED_AT_DROPOFF"].includes(delReq.status);
  const isAssigned = !!rider;

  const steps: TrackingTimelineStep[] = [
    {
      title: "Delivery Request Created",
      description: `Request placed at store on ${new Date(delReq.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      completed: true,
      current: !isAssigned && !isInTransit && !isDelivered,
      date: delReq.createdAt.toISOString(),
    },
    {
      title: isEscrow ? "Ghuba Escrow Secured" : "Cash Settlement Set",
      description: isEscrow
        ? `Deposit of KES ${delReq.escrowAmount.toLocaleString()} secured in Ghuba Escrow`
        : `Payment: ${delReq.paymentType.replace(/_/g, " ")}`,
      completed: true,
      current: false,
      date: delReq.escrowDepositedAt ? delReq.escrowDepositedAt.toISOString() : null,
    },
    {
      title: "Rider Assigned",
      description: riderInfo
        ? `${riderInfo.name} assigned (${riderInfo.vehicle || "Motorbike"} • ${riderInfo.plateNumber || "Pending"})`
        : "Marketplace searching for nearest available rider",
      completed: isAssigned || isInTransit || isDelivered,
      current: isAssigned && !isInTransit && !isDelivered,
      date: null,
    },
    {
      title: "In Transit",
      description: isInTransit
        ? "Package picked up from store and en route to destination"
        : "Awaiting package pickup",
      completed: isInTransit || isDelivered,
      current: isInTransit && !isDelivered,
      date: null,
    },
    {
      title: "Delivered",
      description: isDelivered ? "Package safely handed over to recipient" : "Pending arrival",
      completed: isDelivered,
      current: isDelivered,
      date: delReq.updatedAt ? delReq.updatedAt.toISOString() : null,
    },
  ];

  return {
    orderId: delReq.id,
    trackingNumber: delReq.trackingNumber,
    orderNumber: delReq.orderReference || delReq.id.slice(-6).toUpperCase(),
    status: delReq.status,
    paymentStatus: isEscrow ? "ESCROW_SECURED" : "PENDING_CASH",
    paymentOption: delReq.paymentType,
    paymentMethod: delReq.paymentType,
    deliveryStatus: delReq.status.replace(/_/g, " "),
    shippingMethod: "Ghuba On-Demand Rider Network",
    shippingAddress: { display_name: delReq.dropoffAddress },
    deliveryInstructions: delReq.dropoffInstructions,
    createdAt: delReq.createdAt.toISOString(),
    estimatedDelivery: new Date(new Date(delReq.createdAt).getTime() + 60 * 60 * 1000).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    deliveredAt: isDelivered ? delReq.updatedAt.toISOString() : null,
    pricing: {
      subtotal: delReq.customerDeliveryCharge || delReq.offeredRiderFee,
      discount: 0,
      shipping: delReq.customerDeliveryCharge || delReq.offeredRiderFee,
      tax: 0,
      total: delReq.customerDeliveryCharge || delReq.offeredRiderFee,
    },
    items: [
      {
        id: delReq.id,
        name: delReq.packageDescription || "Marketplace Delivery Package",
        quantity: 1,
        price: delReq.customerDeliveryCharge || delReq.offeredRiderFee,
        totalPrice: delReq.customerDeliveryCharge || delReq.offeredRiderFee,
      },
    ],
    store: {
      name: delReq.company?.name || "Merchant Store",
      slug: delReq.company?.slug || null,
      phone: delReq.pickupContactPhone || delReq.company?.contactPhone || null,
      email: delReq.company?.contactEmail || null,
      logoUrl: delReq.company?.logoUrl || null,
      address: delReq.pickupAddress || null,
    },
    steps,
    rider: riderInfo,
    escrow: {
      paymentType: delReq.paymentType,
      escrowStatus: delReq.escrowStatus,
      escrowAmount: delReq.escrowAmount,
      platformFeePercent: delReq.transactionFeePercent,
      offeredFee: delReq.offeredRiderFee,
      isEscrowSecured: isEscrow && delReq.escrowStatus === "DEPOSITED",
    },
    coordinates: {
      pickup: {
        lat: delReq.pickupLat,
        lng: delReq.pickupLng,
        address: delReq.pickupAddress,
      },
      dropoff: {
        lat: delReq.dropoffLat,
        lng: delReq.dropoffLng,
        address: delReq.dropoffAddress,
      },
      rider:
        rider?.currentLat && rider?.currentLng
          ? { lat: rider.currentLat, lng: rider.currentLng }
          : undefined,
    },
  };
}
