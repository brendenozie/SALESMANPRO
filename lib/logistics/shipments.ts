/**
 * lib/logistics/shipments.ts
 *
 * Bookings of a logistics business, from request to refund. The website, the admin and the driver screens all come
 * through here. `lib/delivery-lifecycle.ts` stays the only place that moves a shipment from one status to another.
 *
 * A shipment is a Delivery with one CustomerOrder (its money) and one Invoice.
 */
import { randomBytes, randomInt } from "crypto";
import type { DeliveryStatus, Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { retryOnConflict } from "@/lib/retryOnConflict";
import { acquireLock, releaseLock } from "@/lib/lock/distributed-lock";
import { ORDER_STATE_FOR, transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { getOrderViewer, maySeeOrder } from "@/lib/orders/orderViewer";
import { verifySignedTrackingToken } from "@/lib/services/trackingToken";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import type { LogisticsServiceType, MovingPricingParams, PricingParams } from "@/lib/logistics-pricing";
import { readPlace } from "./places";
import { isMovingService, normalizeSettings, priceShipment, SERVICE_IDS, type LogisticsSettings, type ShipmentPrice } from "./settings";
import { invalidateLogisticsDashboardCache } from "./tenantGuards";
import { isShipment, notifyShipmentDriver, notifyShipmentTeam, queueShipmentUpdate, sendSoon } from "./shipmentNotifier";
import { CUSTOMER_CANCELLABLE, CUSTOMER_CHANGEABLE, money, PIN_PENDING, type ShipmentMessage } from "./shipmentView";

/** The request is wrong or not allowed. The message is safe to show. */
export class ShipmentError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface ShipmentActor {
  id?: string | null;
  name: string;
}

const COMPANY = { select: { id: true, name: true, slug: true, category: true, variant: true, currency: true } } as const;
const INCLUDE = { company: COMPANY, CustomerOrders: { take: 1, orderBy: { createdAt: "asc" as const } } };
type Loaded = Prisma.DeliveryGetPayload<{ include: typeof INCLUDE }>;

const TRANSACTION = { maxWait: 10_000, timeout: 20_000 };
const inTransaction = <T>(run: (tx: Prisma.TransactionClient) => Promise<T>) => retryOnConflict(() => prisma.$transaction(run, TRANSACTION));

export async function findLogisticsCompany(slugOrId?: string | null) {
  const key = String(slugOrId || "").trim();
  if (!key) return null;
  return prisma.company.findFirst({
    where: /^[0-9a-f]{24}$/i.test(key) ? { id: key } : { OR: [{ slug: key }, { domain: key }] },
    select: COMPANY.select,
  });
}

export async function loadSettings(companyId: string): Promise<LogisticsSettings> {
  const row = await prisma.storeDeliveryConfig.findUnique({ where: { companyId }, select: { logisticsSettings: true } });
  return normalizeSettings(row?.logisticsSettings);
}

// Letters and digits that are not confused with each other when read out.
const CODE = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const newTracking = () => `TRK-${Array.from({ length: 9 }, () => CODE[randomInt(CODE.length)]).join("")}`;
const newPin = () => String(randomInt(1000, 10_000));

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const count = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));

function readMoving(raw: any): (MovingPricingParams & { inventory: Array<{ item: string; qty: number; room: string }>; accessNotes: string }) | null {
  if (!raw || typeof raw !== "object") return null;
  const types = ["STUDIO", "APARTMENT", "HOUSE", "OFFICE", "WAREHOUSE"];
  const inventory = (Array.isArray(raw.inventory) ? raw.inventory : []).slice(0, 200)
    .map((i: any) => ({ item: clean(i?.item, 100), qty: Math.max(1, count(i?.qty, 999)), room: clean(i?.room, 60) }))
    .filter((i: any) => i.item);
  return {
    propertyType: types.includes(raw.propertyType) ? raw.propertyType : "APARTMENT",
    roomsCount: Math.max(1, count(raw.roomsCount, 60)),
    originFloor: count(raw.originFloor, 100),
    destinationFloor: count(raw.destinationFloor, 100),
    originHasElevator: raw.originHasElevator === true,
    destinationHasElevator: raw.destinationHasElevator === true,
    crewSize: Math.max(2, count(raw.crewSize, 40)),
    packingService: raw.packingService === true,
    assemblyService: raw.assemblyService === true,
    heavyItemsCount: count(raw.heavyItemsCount, 100),
    storageDays: count(raw.storageDays, 365),
    inventoryItemsCount: inventory.reduce((n: number, i: any) => n + i.qty, 0),
    accessNotes: clean(raw.accessNotes, 500),
    inventory,
  };
}

/** What a visitor or a member of staff typed, checked. Used for both the price and the booking, so they agree. */
export function readShipment(settings: LogisticsSettings, body: any) {
  const pickup = body.pickup || {};
  const dropoff = body.dropoff || {};
  const parcel = body.packageInfo || {};
  const from = readPlace(pickup.placeKey ?? body.pickupPlaceKey);
  const to = readPlace(dropoff.placeKey ?? body.dropoffPlaceKey);
  const pickupAddress = clean(pickup.address ?? body.pickupAddress, 400);
  const deliveryAddress = clean(dropoff.address ?? body.dropoffAddress ?? body.deliveryAddress, 400);
  if (!pickupAddress || !deliveryAddress) throw new ShipmentError("Both the pickup address and the destination address are required");
  const serviceType = (clean(body.serviceType, 40).toUpperCase() || "STANDARD") as LogisticsServiceType;
  const service = settings.services.find((s) => s.id === serviceType);
  if (!SERVICE_IDS.includes(serviceType) || !service?.enabled) throw new ShipmentError("This service is not available. Please choose another one.");
  const weightKg = Number(parcel.weightKg ?? body.weightKg ?? 1);
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 100_000) throw new ShipmentError("Enter the weight in kilograms");
  const declaredValue = Number(parcel.declaredValue ?? body.declaredValue ?? 0) || 0;
  if (declaredValue < 0 || declaredValue > 1_000_000_000) throw new ShipmentError("Enter a valid value for the goods");
  const packageTypes = ["document", "small", "medium", "large", "freight", "bulk", "box", "parcel"];
  const packageType = clean(parcel.packageType ?? body.packageType, 20).toLowerCase();
  const movingDetails = isMovingService(serviceType) ? readMoving(body.movingDetails) || readMoving({}) : null;
  return {
    serviceType,
    serviceName: service.name,
    pickupAddress,
    deliveryAddress,
    // A position counts only for the address it was issued with.
    pickupCoords: from && from.label === pickupAddress ? from.coords : undefined,
    dropoffCoords: to && to.label === deliveryAddress ? to.coords : undefined,
    weightKg,
    packageType: (packageTypes.includes(packageType) ? packageType : "medium") as NonNullable<PricingParams["packageType"]>,
    isFragile: (parcel.isFragile ?? body.isFragile) === true,
    requiresColdChain: (parcel.requiresColdChain ?? body.requiresColdChain) === true,
    declaredValue,
    isInsured: (parcel.isInsured ?? body.isInsured) === true && declaredValue > 0,
    movingDetails,
  };
}

function readDate(value: unknown): Date | null {
  if (value === undefined || value === null || value === "") return null;
  const raw = String(value);
  // A date without a time means the working day, not midnight the day before in another time zone.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T09:00:00+03:00` : raw);
  if (Number.isNaN(date.getTime())) throw new ShipmentError("Choose a valid date");
  if (date.getTime() < Date.now() - 24 * 3600_000) throw new ShipmentError("Choose a date that has not passed");
  if (date.getTime() > Date.now() + 366 * 24 * 3600_000) throw new ShipmentError("Choose a date within the next year");
  return date;
}

export interface Booked {
  duplicate: boolean;
  delivery: { id: string; trackingNumber: string; status: DeliveryStatus; totalAmount: number | null };
  orderId: string | null;
  invoiceNumber: string | null;
  price: ShipmentPrice;
}

type BookingCompany = NonNullable<Awaited<ReturnType<typeof findLogisticsCompany>>>;

export async function bookShipment(input: {
  company: BookingCompany;
  body: any;
  /** Staff bookings may carry an agreed price. A price from the website is ignored. */
  agreedPrice?: number | null;
  user?: { id?: string | null; name?: string | null; email?: string | null } | null;
  staff?: ShipmentActor | null;
}): Promise<Booked> {
  const { company, body, staff } = input;
  const settings = await loadSettings(company.id);
  const s = readShipment(settings, body);
  const currency = company.currency || "KES";
  const customer = body.customer || {};
  const pickup = body.pickup || {};
  const dropoff = body.dropoff || {};
  const parcel = body.packageInfo || {};

  const customerName = clean(customer.name, 120) || clean(input.user?.name, 120);
  const customerPhone = clean(customer.phone, 30);
  const customerEmail = (clean(customer.email, 254) || (staff ? "" : clean(input.user?.email, 254))).toLowerCase();
  if (!customerName) throw new ShipmentError("Enter the customer's name");
  if (customerPhone.replace(/\D/g, "").length < 9 && !/^\S+@\S+\.\S+$/.test(customerEmail)) {
    throw new ShipmentError("Enter a valid phone number or email address, so we can send updates");
  }
  if (customerEmail && !/^\S+@\S+\.\S+$/.test(customerEmail)) throw new ShipmentError("Enter a valid email address");

  let price = priceShipment(settings, currency, s);
  const agreed = staff && input.agreedPrice !== undefined && input.agreedPrice !== null ? Number(input.agreedPrice) : null;
  if (agreed !== null && (!Number.isFinite(agreed) || agreed < 0)) throw new ShipmentError("Enter a valid price");
  const total = agreed ?? (price.priced ? price.quote.total : null);
  const tax = agreed === null && price.priced ? price.quote.tax : agreed !== null ? taxInside(agreed, settings) : 0;

  const asked = clean(body.paymentMethod, 30).toUpperCase() || "CASH_ON_DELIVERY";
  const onDelivery = asked === "CASH_ON_DELIVERY";
  if (!staff && total !== null) {
    if (onDelivery && !settings.acceptPayOnDelivery) throw new ShipmentError("This business takes payment before delivery. Please choose online payment.");
    if (!onDelivery && !settings.acceptOnlinePayment) throw new ShipmentError("This business takes payment on delivery. Please choose that option.");
  }
  const scheduledAt = readDate(dropoff.scheduledAt ?? body.scheduledFor) || new Date();
  const status: DeliveryStatus =
    total === null || (!settings.autoConfirm && !staff) ? "REQUESTED" : onDelivery ? "CONFIRMED" : "PENDING_PAYMENT";

  const bookingKey = clean(body.idempotencyKey, 100) || null;
  const lock = await acquireLock(`shipment-book:${company.id}:${bookingKey || `${customerPhone}|${customerEmail}|${s.pickupAddress}|${s.deliveryAddress}`}`.slice(0, 400), 30);
  if (!lock) throw new ShipmentError("This booking is already being saved. Please wait a moment.", 409);
  try {
    const twin = await prisma.delivery.findFirst({
      where: {
        companyId: company.id,
        ...(bookingKey
          ? { bookingKey }
          : {
              pickupAddress: s.pickupAddress, deliveryAddress: s.deliveryAddress, serviceType: s.serviceType, weightKg: s.weightKg,
              customerContact: customerPhone || null, customerEmail: customerEmail || null, createdAt: { gte: new Date(Date.now() - 30_000) },
            }),
      },
      include: { CustomerOrders: { take: 1, select: { id: true, invoices: { take: 1, select: { invoiceNumber: true } } } } },
    });
    if (twin) {
      return { duplicate: true, delivery: twin, orderId: twin.CustomerOrders[0]?.id ?? null, invoiceNumber: twin.CustomerOrders[0]?.invoices?.[0]?.invoiceNumber ?? null, price };
    }

    const consumerId = staff ? await customerOf(company.id, body.consumerId) : await consumerFor(company.id, input.user?.id);
    const saved = await inTransaction(async (tx) => {
      const trackingNumber = newTracking();
      const state = ORDER_STATE_FOR[status];
      const order = await tx.customerOrder.create({
        data: {
          Company: { connect: { id: company.id } },
          consumerId,
          name: customerName,
          email: customerEmail || null,
          phone: customerPhone || null,
          shippingAddress: { address: s.deliveryAddress, display_name: s.deliveryAddress, ...(s.dropoffCoords || {}) },
          orderSource: "WEBSITE",
          status: (state?.status || "PENDING") as any,
          paymentOption: asked,
          totalPrice: total ?? 0,
          totalFinalPrice: total ?? 0,
          totalTax: tax,
          deliveryFee: total ?? 0,
          delivery: true,
          trackingNumber,
          deliveryStatus: state?.deliveryStatus || (status === "REQUESTED" ? "Waiting for the business" : "Waiting for payment"),
          notes: `${s.serviceName}: ${s.pickupAddress} to ${s.deliveryAddress}`,
        },
      });
      const moving = s.movingDetails;
      const delivery = await tx.delivery.create({
        data: {
          companyId: company.id,
          trackingNumber,
          status,
          bookingKey,
          serviceType: s.serviceType,
          consumerId,
          customerName,
          customerContact: customerPhone || null,
          customerEmail: customerEmail || null,
          senderName: clean(pickup.contactName, 120) || customerName,
          senderPhone: clean(pickup.contactPhone, 30) || customerPhone || null,
          recipientName: clean(dropoff.contactName, 120) || null,
          recipientPhone: clean(dropoff.contactPhone, 30) || null,
          pickupAddress: s.pickupAddress,
          deliveryAddress: s.deliveryAddress,
          latlngPickup: s.pickupCoords ? `${s.pickupCoords.lat},${s.pickupCoords.lng}` : null,
          latlngDelivery: s.dropoffCoords ? `${s.dropoffCoords.lat},${s.dropoffCoords.lng}` : null,
          deliveryInstructions: [clean(pickup.notes, 500) && `Pickup: ${clean(pickup.notes, 500)}`, clean(dropoff.notes, 500)].filter(Boolean).join("\n") || null,
          packageDescription: moving
            ? `${s.serviceName}: ${moving.propertyType?.toLowerCase()}, ${moving.roomsCount} rooms, crew of ${moving.crewSize}, ${moving.inventoryItemsCount} listed items`
            : clean(parcel.description, 300) || "Parcel",
          packageValue: s.declaredValue,
          packageInsurance: agreed === null && price.priced ? price.quote.insuranceFee : 0,
          packageType: moving ? "moving" : s.packageType,
          packageDimensions: clean(parcel.dimensionsCm, 60) || null,
          packageQuantity: Math.max(1, count(parcel.quantity ?? 1, 100_000)),
          packageWeightKg: s.weightKg,
          weightKg: s.weightKg,
          deliveryFee: total,
          totalAmount: total,
          priceBreakdown: (agreed === null && price.priced ? price.quote : undefined) as any,
          totalDistanceKm: price.priced && price.quote.distanceSource === "COORDINATES" ? price.quote.estimatedDistanceKm : null,
          estimatedTravelTime: price.priced && price.quote.distanceSource === "COORDINATES" ? price.quote.estimatedTimeMins : null,
          scheduledFor: scheduledAt,
          notes: moving
            ? JSON.stringify({ serviceType: s.serviceType, movingDetails: moving, notes: clean(parcel.notes, 1000) })
            : [s.isFragile && "Fragile.", s.requiresColdChain && "Keep cold.", clean(parcel.notes, 1000)].filter(Boolean).join(" ") || null,
          CustomerOrders: { connect: [{ id: order.id }] },
        },
      });
      const invoice = total !== null ? await tx.invoice.create({ data: invoiceData(company.id, order, delivery, total, tax, currency) }) : null;
      await tx.deliveryProof.create({
        data: { deliveryId: delivery.id, type: "OTP", otpCode: newPin(), recipientName: delivery.recipientName || customerName, recipientPhone: delivery.recipientPhone || customerPhone || null, notes: PIN_PENDING },
      });
      await tx.deliveryTracking.create({
        data: {
          deliveryId: delivery.id, lat: 0, lng: 0, status, locationName: s.pickupAddress,
          note: staff ? `Booked by ${staff.name}` : status === "REQUESTED" ? (total === null ? "Request received. Waiting for a price." : "Booking received. Waiting for approval.") : status === "CONFIRMED" ? "Booking confirmed" : "Booking saved. Waiting for payment.",
        },
      });
      await tx.delivery.update({ where: { id: delivery.id }, data: queueShipmentUpdate(delivery, status, company) });
      return { order, delivery, invoice };
    });

    sendSoon(saved.delivery.id);
    if (!staff) {
      void notifyShipmentTeam(saved.delivery, company, {
        key: "booked",
        title: total === null ? `Price needed: ${saved.delivery.trackingNumber}` : `New booking: ${saved.delivery.trackingNumber}`,
        message: `${customerName}: ${s.serviceName}, ${s.pickupAddress} to ${s.deliveryAddress}.${total === null ? " Send a price to continue." : ` ${money(total, currency)}, ${onDelivery ? "pay on delivery" : "online payment"}.`}`,
        urgent: status === "REQUESTED",
      });
    }
    await invalidateLogisticsDashboardCache(company.id);
    return { duplicate: false, delivery: saved.delivery, orderId: saved.order.id, invoiceNumber: saved.invoice?.invoiceNumber ?? null, price };
  } finally {
    await releaseLock(lock);
  }
}

const taxInside = (total: number, settings: LogisticsSettings) => Math.round(total - total / (1 + settings.rates.taxRate));

function invoiceData(companyId: string, order: { id: string; consumerId?: string | null }, d: { trackingNumber: string; customerName?: string | null; customerEmail?: string | null; customerContact?: string | null; serviceType?: string | null }, total: number, tax: number, currency: string) {
  return {
    companyId, orderId: order.id, consumerId: order.consumerId || null, invoiceNumber: `INV-${d.trackingNumber}`,
    customerName: d.customerName || null, customerEmail: d.customerEmail || null, customerPhone: d.customerContact || null,
    subtotal: total - tax, taxAmount: tax, amount: total, amountDue: total, currency, status: "PENDING" as const,
    dueDate: new Date(Date.now() + 7 * 24 * 3600_000),
    notes: `${isMovingService(d.serviceType) ? "Moving" : "Last Mile"} - ${d.trackingNumber}`,
  };
}

async function consumerFor(companyId: string, userId?: string | null): Promise<string | null> {
  if (!userId) return null;
  // One customer record for each person: Consumer.userId is unique across businesses.
  const known = await prisma.consumer.findUnique({ where: { userId }, select: { id: true } });
  if (known) return known.id;
  return (await prisma.consumer.create({ data: { companyId, userId }, select: { id: true } })).id;
}
async function customerOf(companyId: string, consumerId: unknown): Promise<string | null> {
  if (typeof consumerId !== "string" || !/^[0-9a-f]{24}$/i.test(consumerId)) return null;
  return (await prisma.consumer.findFirst({ where: { id: consumerId, companyId }, select: { id: true } }))?.id ?? null;
}

export async function loadShipment(where: Prisma.DeliveryWhereInput): Promise<Loaded> {
  const d = await prisma.delivery.findFirst({ where, include: INCLUDE });
  if (!d) throw new ShipmentError("Shipment not found", 404);
  return d;
}
const paid = (d: Loaded) => d.CustomerOrders[0]?.paymentStatus === "COMPLETED";
const payOnDelivery = (d: Loaded) => (d.CustomerOrders[0]?.paymentOption || "CASH_ON_DELIVERY") === "CASH_ON_DELIVERY";
const actorIds = (a: ShipmentActor) => ({ actorId: a.id || undefined, actorName: a.name });

/* ------------------------------- the team ------------------------------- */

/** Sends the customer a price to accept. Also changes the price of a booking that has not been paid or collected. */
export async function sendQuote(input: { companyId: string; deliveryId: string; amount: number; note?: string | null; actor: ShipmentActor }) {
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) throw new ShipmentError("Enter a price above zero");
  if (paid(d)) throw new ShipmentError("This shipment is already paid, so its price cannot change", 409);
  if (!["REQUESTED", "QUOTED", "PENDING"].includes(d.status)) throw new ShipmentError("A price can be sent only before the booking is confirmed", 409);
  const order = d.CustomerOrders[0];
  const settings = await loadSettings(d.companyId);
  const tax = taxInside(amount, settings);
  const note = clean(input.note, 500);
  if (d.status === "PENDING") await transitionDeliveryStatus({ deliveryId: d.id, nextStatus: "REQUESTED", ...actorIds(input.actor), note: "Price requested" });
  await inTransaction(async (tx) => {
    const fresh = await tx.delivery.update({ where: { id: d.id }, data: { deliveryFee: amount, totalAmount: amount, priceBreakdown: { agreed: true, total: amount, tax, note } as any } });
    if (order) {
      await tx.customerOrder.update({ where: { id: order.id }, data: { totalPrice: amount, totalFinalPrice: amount, totalTax: tax, deliveryFee: amount } });
      const bill = await tx.invoice.findFirst({ where: { orderId: order.id, companyId: d.companyId }, select: { id: true } });
      if (bill) await tx.invoice.update({ where: { id: bill.id }, data: { subtotal: amount - tax, taxAmount: tax, amount, amountDue: amount, status: "PENDING" } });
      else await tx.invoice.create({ data: invoiceData(d.companyId, order, d, amount, tax, d.company.currency || "KES") });
    }
    // The move to QUOTED tells the customer. A changed price on an open quote has no move, so it is told here.
    if (fresh.status === "QUOTED") {
      await tx.delivery.update({ where: { id: d.id }, data: queueShipmentUpdate(fresh, "QUOTED", d.company, note) });
      await tx.deliveryTracking.create({ data: { deliveryId: d.id, lat: 0, lng: 0, status: "QUOTED", note: `New price sent by ${input.actor.name}: ${money(amount, d.company.currency)}` } });
    }
  });
  if (d.status === "QUOTED") sendSoon(d.id);
  else await transitionDeliveryStatus({ deliveryId: d.id, nextStatus: "QUOTED", ...actorIds(input.actor), customerNote: note || undefined, note: `Price sent by ${input.actor.name}: ${money(amount, d.company.currency)}` });
}

/** Approves a booking. Someone who chose to pay online is asked to pay first. */
export async function confirmShipment(input: { companyId: string; deliveryId: string; actor: ShipmentActor; byCustomer?: boolean }) {
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  if (!["REQUESTED", "QUOTED", "PENDING"].includes(d.status)) throw new ShipmentError("This booking is already being handled", 409);
  if (d.totalAmount === null || d.totalAmount === undefined) throw new ShipmentError("Send the customer a price first", 409);
  const next: DeliveryStatus = payOnDelivery(d) || paid(d) || d.totalAmount === 0 ? "CONFIRMED" : "PENDING_PAYMENT";
  await transitionDeliveryStatus({ deliveryId: d.id, nextStatus: next, ...actorIds(input.actor), note: input.byCustomer ? "Price accepted by the customer" : `Approved by ${input.actor.name}` });
  if (input.byCustomer) void notifyShipmentTeam(d, d.company, { key: "accepted", title: `Price accepted: ${d.trackingNumber}`, message: `${d.customerName || "The customer"} accepted ${money(d.totalAmount, d.company.currency)}.` });
  return next;
}

export async function cancelShipment(input: { companyId: string; deliveryId: string; actor: ShipmentActor; reason?: string | null; byCustomer?: boolean }) {
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  if (d.status === "CANCELLED") return;
  if (input.byCustomer && !CUSTOMER_CANCELLABLE.includes(d.status)) throw new ShipmentError("This shipment is already on its way. Please contact us.", 409);
  const reason = clean(input.reason, 300);
  if (!input.byCustomer && !reason) throw new ShipmentError("Give a reason. The customer will see it.");
  await transitionDeliveryStatus({
    deliveryId: d.id, nextStatus: "CANCELLED", ...actorIds(input.actor), customerNote: reason || undefined,
    note: `Cancelled by ${input.byCustomer ? "the customer" : input.actor.name}${reason ? `: ${reason}` : ""}`,
  });
  void notifyShipmentDriver(d, d.company, { key: "cancelled", title: `Cancelled: ${d.trackingNumber}`, message: "This delivery has been cancelled. You do not need to do it." });
}

/** Changes the planned day. After a failed attempt this also puts the shipment back in the dispatch queue. */
export async function moveShipment(input: { companyId: string; deliveryId: string; date: unknown; actor: ShipmentActor; byCustomer?: boolean }) {
  const date = readDate(input.date);
  if (!date) throw new ShipmentError("Choose the new date");
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  if (!CUSTOMER_CHANGEABLE.includes(d.status)) throw new ShipmentError("The date can no longer be changed for this shipment", 409);
  if (d.status === "FAILED_DELIVERY" || d.status === "FAILED_PICKUP") {
    await transitionDeliveryStatus({ deliveryId: d.id, nextStatus: "RESCHEDULED", ...actorIds(input.actor), note: "New attempt being arranged" });
  }
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: process.env.LOGISTICS_TIMEZONE || "Africa/Nairobi" }).format(date);
  await inTransaction(async (tx) => {
    const fresh = await tx.delivery.update({ where: { id: d.id }, data: { scheduledFor: date } });
    await tx.delivery.update({ where: { id: d.id }, data: queueShipmentUpdate(fresh, "MOVED", d.company, day) });
    await tx.deliveryTracking.create({ data: { deliveryId: d.id, riderId: input.actor.id || null, lat: 0, lng: 0, status: null, note: `Moved to ${day} by ${input.byCustomer ? "the customer" : input.actor.name}` } });
  });
  sendSoon(d.id);
  if (input.byCustomer) void notifyShipmentTeam(d, d.company, { key: `moved-${date.getTime()}`, title: `New date: ${d.trackingNumber}`, message: `${d.customerName || "The customer"} moved it to ${day}.` });
  void notifyShipmentDriver(d, d.company, { key: `moved-${date.getTime()}`, title: `New date: ${d.trackingNumber}`, message: `Now planned for ${day}.` });
  await invalidateLogisticsDashboardCache(d.companyId);
}

export async function issueNewPin(input: { companyId: string; deliveryId: string; actor: ShipmentActor }) {
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  if (["DELIVERED", "COMPLETED", "CANCELLED", "RETURNED"].includes(d.status)) throw new ShipmentError("This shipment is closed", 409);
  await inTransaction(async (tx) => {
    const old = await tx.deliveryProof.findFirst({ where: { deliveryId: d.id, notes: PIN_PENDING, otpCode: { not: null } }, select: { id: true } });
    if (old) await tx.deliveryProof.update({ where: { id: old.id }, data: { otpCode: newPin() } });
    else await tx.deliveryProof.create({ data: { deliveryId: d.id, type: "OTP", otpCode: newPin(), notes: PIN_PENDING, recipientName: d.recipientName || d.customerName, recipientPhone: d.recipientPhone || d.customerContact } });
    const fresh = await tx.delivery.findUniqueOrThrow({ where: { id: d.id } });
    await tx.delivery.update({ where: { id: d.id }, data: queueShipmentUpdate(fresh, "PIN", d.company) });
    await tx.deliveryTracking.create({ data: { deliveryId: d.id, riderId: input.actor.id || null, lat: 0, lng: 0, status: null, note: `New handover PIN sent by ${input.actor.name}` } });
  });
  sendSoon(d.id);
}

/* ------------------------------- messages ------------------------------- */

export async function addShipmentMessage(input: { companyId: string; deliveryId: string; from: ShipmentMessage["from"]; to: ShipmentMessage["to"]; kind?: ShipmentMessage["kind"]; text: unknown; actor: ShipmentActor }) {
  const text = clean(input.text, 1001);
  if (!text) throw new ShipmentError("Write a message first");
  if (text.length > 1000) throw new ShipmentError("Keep messages under 1000 characters");
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  if (input.to === "DRIVER" && !d.riderId) throw new ShipmentError("No driver is assigned yet", 409);
  const message: ShipmentMessage = { id: randomBytes(8).toString("hex"), from: input.from, to: input.to, kind: input.kind || "MESSAGE", name: input.actor.name.slice(0, 80), text, at: new Date().toISOString() };
  const messages = await inTransaction(async (tx) => {
    const fresh = await tx.delivery.findUniqueOrThrow({ where: { id: d.id } });
    const all = [...((Array.isArray(fresh.messages) ? fresh.messages : []) as unknown as ShipmentMessage[]), message].slice(-200);
    await tx.delivery.update({
      where: { id: d.id },
      data: {
        messages: all as any,
        ...(input.kind === "INSTRUCTION" ? { deliveryInstructions: [fresh.deliveryInstructions, text].filter(Boolean).join("\n").slice(-2000) } : {}),
        ...(input.to === "CUSTOMER" ? queueShipmentUpdate(fresh, "MESSAGE", d.company, text) : {}),
      },
    });
    return all;
  });
  const what = input.kind === "COMPLAINT" ? "Complaint" : input.kind === "INSTRUCTION" ? "Delivery instruction" : "Message";
  const title = `${what} from ${message.name}: ${d.trackingNumber}`;
  if (input.to === "CUSTOMER") sendSoon(d.id);
  if (input.from !== "TEAM") void notifyShipmentTeam(d, d.company, { key: `message-${message.id}`, title, message: text, urgent: input.kind === "COMPLAINT", exceptUserId: input.actor.id });
  // Instructions go straight to the driver as well. Complaints are for the team only.
  if (input.to === "DRIVER" || (input.from === "CUSTOMER" && input.kind === "INSTRUCTION")) void notifyShipmentDriver(d, d.company, { key: `message-${message.id}`, title, message: text });
  return messages;
}

/** Staff or the driver say they have read something. A customer hears back about an instruction. */
export async function acknowledgeMessage(input: { companyId: string; deliveryId: string; messageId: string; actor: ShipmentActor; asDriver?: boolean }) {
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  const told = await inTransaction(async (tx) => {
    const fresh = await tx.delivery.findUniqueOrThrow({ where: { id: d.id } });
    const all = (Array.isArray(fresh.messages) ? fresh.messages : []) as unknown as ShipmentMessage[];
    const target = all.find((m) => m.id === input.messageId);
    if (!target) throw new ShipmentError("Message not found", 404);
    if (target.seen) return null;
    const next = all.map((m) => (m.id === target.id ? { ...m, seen: { name: input.actor.name.slice(0, 80), at: new Date().toISOString() } } : m));
    await tx.delivery.update({
      where: { id: d.id },
      data: { messages: next as any, ...(target.from === "CUSTOMER" && target.kind === "INSTRUCTION" ? queueShipmentUpdate(fresh, "INSTRUCTION_SEEN", d.company, input.asDriver ? `${input.actor.name}, your driver` : "our team") : {}) },
    });
    return target;
  });
  if (told?.from === "CUSTOMER") sendSoon(d.id);
  if (told && input.asDriver) void notifyShipmentTeam(d, d.company, { key: `seen-${told.id}`, title: `Seen by the driver: ${d.trackingNumber}`, message: `${input.actor.name} has read: "${told.text.slice(0, 200)}"`, exceptUserId: input.actor.id });
}

/* --------------------------------- money --------------------------------- */

const STAFF_METHODS = { CASH: "CASH", MPESA: "MPESA", CARD: "CARD", BANK: "CASH" } as const;

/** Money the business received itself: cash at the door, its own till, a bank transfer. */
export async function recordShipmentPayment(input: { companyId: string; deliveryId: string; method: string; reference?: string | null; actor: ShipmentActor; amount?: number | null }) {
  const method = String(input.method || "").toUpperCase() as keyof typeof STAFF_METHODS;
  if (!(method in STAFF_METHODS)) throw new ShipmentError("Choose how the customer paid");
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  const order = d.CustomerOrders[0];
  const total = Number(d.totalAmount || 0);
  if (!order || total <= 0) throw new ShipmentError("This shipment has no price yet", 409);
  if (order.paymentStatus === "COMPLETED") throw new ShipmentError("This shipment is already paid", 409);
  if (order.paymentStatus === "REFUNDED") throw new ShipmentError("This shipment was refunded", 409);
  if (["CANCELLED", "REQUESTED", "QUOTED"].includes(d.status)) throw new ShipmentError("Confirm the booking before recording a payment", 409);
  if (input.amount !== undefined && input.amount !== null && Math.abs(Number(input.amount) - total) > 0.01) throw new ShipmentError(`The full amount is ${money(total, d.company.currency)}`);
  const reference = clean(input.reference, 80);
  const { syncAuthoritativePayment } = await import("@/lib/payments/syncPayment");
  await syncAuthoritativePayment({
    orderId: order.id,
    // One id for each shipment, so a second tap finds the same payment. "CASH-" marks money already with the business.
    transactionId: `CASH-${d.trackingNumber}`,
    providerTransactionId: reference || undefined,
    internalReference: d.trackingNumber,
    amount: total, feeAmount: 0, currency: d.company.currency || "KES", provider: STAFF_METHODS[method], channel: "WEBSITE", status: "COMPLETED",
    companyId: d.companyId, settlementStatus: "NOT_APPLICABLE",
    metadata: { ownership: "MERCHANT_MANAGED", method, reference, recordedBy: input.actor.name, recordedById: input.actor.id || null },
  });
  await prisma.deliveryTracking.create({ data: { deliveryId: d.id, riderId: input.actor.id || null, lat: 0, lng: 0, status: null, note: `Payment of ${money(total, d.company.currency)} received by ${input.actor.name} (${method.toLowerCase()})` } });
}

/** Records a refund the business has made. It does not move money. */
export async function recordShipmentRefund(input: { companyId: string; deliveryId: string; reference?: string | null; note?: string | null; actor: ShipmentActor }) {
  const d = await loadShipment({ id: input.deliveryId, companyId: input.companyId });
  const order = d.CustomerOrders[0];
  if (!order || order.paymentStatus !== "COMPLETED") throw new ShipmentError("There is no payment to refund", 409);
  if (!["CANCELLED", "RETURNED", "FAILED_DELIVERY", "FAILED_PICKUP", "DISPUTED"].includes(d.status)) throw new ShipmentError("Cancel or return the shipment before refunding it", 409);
  const payment = await prisma.payment.findFirst({ where: { orderId: order.id, status: "COMPLETED" }, orderBy: { createdAt: "desc" } });
  const amount = Number(payment?.grossAmount ?? payment?.amount ?? d.totalAmount ?? 0);
  const { syncAuthoritativePayment } = await import("@/lib/payments/syncPayment");
  await syncAuthoritativePayment({
    orderId: order.id, transactionId: `RFD-${d.trackingNumber}`, providerTransactionId: clean(input.reference, 80) || undefined, internalReference: d.trackingNumber,
    amount, feeAmount: 0, currency: d.company.currency || "KES", provider: payment?.provider || "CASH", channel: "WEBSITE", status: "REFUNDED", companyId: d.companyId,
    metadata: { ...((payment?.metadata as any)?.ownership ? { ownership: (payment!.metadata as any).ownership } : {}), recordedBy: input.actor.name, note: clean(input.note, 300) },
  });
  await prisma.deliveryTracking.create({ data: { deliveryId: d.id, riderId: input.actor.id || null, lat: 0, lng: 0, status: null, note: `Refund of ${money(amount, d.company.currency)} recorded by ${input.actor.name}` } });
}

/**
 * Called by syncAuthoritativePayment once a payment or refund is final, whichever gateway or person it came from.
 * It confirms the booking, settles the invoice and puts the order back in step with the shipment.
 */
export async function afterShipmentPayment(orderId: string, status: "COMPLETED" | "REFUNDED", amount: number): Promise<void> {
  const order = await prisma.customerOrder.findUnique({ where: { id: orderId }, select: { id: true, deliveryId: true, companyId: true } });
  if (!order?.deliveryId || !order.companyId) return;
  const d = await prisma.delivery.findFirst({ where: { id: order.deliveryId, companyId: order.companyId }, include: { company: COMPANY } });
  if (!d || !isShipment(d, d.company)) return;
  const said = money(amount, d.company.currency);
  let current = d.status;
  if (status === "COMPLETED" && ["PENDING_PAYMENT", "QUOTED", "REQUESTED"].includes(current)) {
    await transitionDeliveryStatus({ deliveryId: d.id, nextStatus: "CONFIRMED", actorName: "Payment", note: `Payment of ${said} received. Booking confirmed.` });
    current = "CONFIRMED";
  }
  await inTransaction(async (tx) => {
    // The payment service marks every paid order PAID, also one that is already on the road or delivered.
    const state = ORDER_STATE_FOR[current];
    if (state) await tx.customerOrder.update({ where: { id: order.id }, data: { status: (status === "REFUNDED" ? "REFUNDED" : state.status) as any, deliveryStatus: state.deliveryStatus } });
    await tx.invoice.updateMany({
      where: { orderId: order.id, companyId: d.companyId },
      data: status === "COMPLETED" ? { status: "PAID", amountPaid: amount, amountDue: 0 } : { status: "CANCELLED", amountPaid: 0, amountDue: 0 },
    });
    const fresh = await tx.delivery.findUniqueOrThrow({ where: { id: d.id } });
    // The gateway's notice and the customer's return both report the same payment.
    const event = status === "COMPLETED" ? "PAYMENT_RECEIVED" : "PAYMENT_REFUNDED";
    const told = ((fresh.customerUpdates || []) as any[]).some((u) => u?.event === event);
    if (!told) await tx.delivery.update({ where: { id: d.id }, data: queueShipmentUpdate(fresh, event, d.company, said) });
  });
  sendSoon(d.id);
  if (status === "COMPLETED" && current === "CANCELLED") {
    void notifyShipmentTeam(d, d.company, { key: "paid-after-cancel", title: `Refund needed: ${d.trackingNumber}`, message: `${said} arrived after this shipment was cancelled.`, urgent: true });
  }
  await invalidateLogisticsDashboardCache(d.companyId);
}

/* ------------------------------ the customer ------------------------------ */

/**
 * Who is asking about a shipment. A tracking number alone shows progress: it is on the parcel. The person who booked
 * it proves it with the signed link we sent, their account, or the phone number on the booking.
 * `trusted` is false for the phone number, because the driver knows it too: the PIN is not shown for it.
 */
export async function customerAccess(
  d: { companyId: string; trackingNumber: string; customerContact?: string | null; customerEmail?: string | null; consumerId?: string | null; CustomerOrders?: Array<{ consumerId?: string | null; email?: string | null }> },
  proof: { token?: string | null; phone?: string | null; user?: { id?: string | null; role?: string | null } | null },
): Promise<{ owner: boolean; trusted: boolean }> {
  const link = proof.token ? verifySignedTrackingToken(proof.token) : null;
  if (link && link.companyId === d.companyId && link.reference.toUpperCase() === d.trackingNumber.toUpperCase()) return { owner: true, trusted: true };
  if (proof.user?.id) {
    const viewer = await getOrderViewer(proof.user);
    if (viewer) {
      const own = { ...viewer, isPlatformStaff: false };
      if (maySeeOrder({ consumerId: d.consumerId, email: d.customerEmail }, own) || (d.CustomerOrders || []).some((o) => maySeeOrder(o, own))) return { owner: true, trusted: true };
    }
  }
  const tail = (p?: string | null) => normalizePhoneNumber(p || "").replace(/\D/g, "").slice(-9);
  const given = tail(proof.phone);
  return { owner: given.length === 9 && given === tail(d.customerContact), trusted: false };
}

export type CustomerAction = "ACCEPT_QUOTE" | "DECLINE_QUOTE" | "CANCEL" | "RESCHEDULE" | "MESSAGE" | "INSTRUCTION" | "COMPLAINT";

/** Everything a customer may do to their own shipment. The caller has already checked who they are. */
export async function customerAct(d: { id: string; companyId: string; customerName?: string | null }, body: any) {
  const at = { companyId: d.companyId, deliveryId: d.id };
  const actor: ShipmentActor = { name: d.customerName || "Customer" };
  switch (clean(body.action, 40).toUpperCase() as CustomerAction) {
    case "ACCEPT_QUOTE": {
      const shipment = await loadShipment({ id: d.id, companyId: d.companyId });
      if (shipment.status !== "QUOTED") throw new ShipmentError("There is no open price to accept", 409);
      const method = clean(body.paymentMethod, 30).toUpperCase();
      if (method && shipment.CustomerOrders[0]) {
        const settings = await loadSettings(d.companyId);
        const later = method === "CASH_ON_DELIVERY";
        if (later ? !settings.acceptPayOnDelivery : !settings.acceptOnlinePayment) throw new ShipmentError("This way of paying is not available");
        await prisma.customerOrder.update({ where: { id: shipment.CustomerOrders[0].id }, data: { paymentOption: later ? "CASH_ON_DELIVERY" : "ONLINE" } });
      }
      return { message: (await confirmShipment({ ...at, actor, byCustomer: true })) === "PENDING_PAYMENT" ? "Price accepted. Please pay to confirm your booking." : "Your booking is confirmed." };
    }
    case "DECLINE_QUOTE": {
      const shipment = await loadShipment({ id: d.id, companyId: d.companyId });
      if (shipment.status !== "QUOTED") throw new ShipmentError("There is no open price to decline", 409);
      await cancelShipment({ ...at, actor, byCustomer: true, reason: clean(body.reason, 300) || "Price declined" });
      return { message: "You declined the price. Nothing will be charged." };
    }
    case "CANCEL":
      await cancelShipment({ ...at, actor, byCustomer: true, reason: body.reason });
      return { message: "Your booking has been cancelled." };
    case "RESCHEDULE":
      await moveShipment({ ...at, actor, byCustomer: true, date: body.scheduledFor });
      return { message: "The new date is saved." };
    case "INSTRUCTION":
    case "MESSAGE":
    case "COMPLAINT":
      await addShipmentMessage({ ...at, actor, from: "CUSTOMER", to: "TEAM", kind: clean(body.action, 40).toUpperCase() as any, text: body.text });
      return { message: "Sent. We will reply here and by message." };
    default:
      throw new ShipmentError("Unsupported action");
  }
}
