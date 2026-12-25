/** The shipments table of the admin. One query for the page and the API, so both show the same thing. */
import type { DeliveryStatus, Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { AWAITING_ASSIGNMENT, AWAITING_PICKUP, bucketOf, CANCELLED, DELIVERED, FAILED, IN_TRANSIT, NEEDS_ATTENTION, RETURNED, type DeliveryBucket } from "./deliveryStatusGroups";
import { statusLabel, type ShipmentMessage } from "./shipmentView";

const BUCKETS: Record<DeliveryBucket, DeliveryStatus[]> = {
  awaiting_assignment: AWAITING_ASSIGNMENT, awaiting_pickup: AWAITING_PICKUP, in_transit: IN_TRANSIT, delivered: DELIVERED,
  failed: FAILED, attention: NEEDS_ATTENTION, cancelled: CANCELLED, returned: RETURNED,
};
const PAGE = 50;

export interface ShipmentRow {
  id: string; trackingNumber: string; status: string; statusLabel: string; bucket: DeliveryBucket;
  customerName: string | null; customerContact: string | null; pickupAddress: string | null; deliveryAddress: string | null;
  packageDescription: string | null; weightKg: number | null; serviceType: string | null; total: number | null; paid: boolean; paymentOption: string | null;
  driver: string | null; vehicle: string | null; scheduledFor: string | null; createdAt: string; unread: number;
}
export interface ShipmentList { rows: ShipmentRow[]; counts: Record<DeliveryBucket, number>; total: number; page: number; pages: number }

export async function listShipments(companyId: string, o: { bucket?: string | null; search?: string | null; page?: number; scope?: Record<string, unknown> }): Promise<ShipmentList> {
  const base: Prisma.DeliveryWhereInput = { companyId, AND: [o.scope || {}] };
  const search = o.search?.trim().slice(0, 100);
  const statuses = BUCKETS[o.bucket as DeliveryBucket];
  const where: Prisma.DeliveryWhereInput = {
    ...base,
    ...(statuses ? { status: { in: statuses } } : {}),
    ...(search ? { OR: (["trackingNumber", "customerName", "customerContact", "recipientName", "recipientPhone", "pickupAddress", "deliveryAddress", "riderName"] as const).map((f) => ({ [f]: { contains: search, mode: "insensitive" as const } })) } : {}),
  };
  const page = Math.max(1, Math.floor(o.page || 1));
  const [deliveries, total, groups] = await Promise.all([
    prisma.delivery.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE,
      select: {
        id: true, trackingNumber: true, status: true, customerName: true, customerContact: true, pickupAddress: true, deliveryAddress: true, packageDescription: true, weightKg: true, serviceType: true,
        totalAmount: true, riderName: true, scheduledFor: true, createdAt: true, messages: true,
        vehicle: { select: { registration: true } }, CustomerOrders: { take: 1, select: { paymentStatus: true, paymentOption: true } },
      },
    }),
    prisma.delivery.count({ where }),
    prisma.delivery.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(Object.keys(BUCKETS).map((k) => [k, 0])) as Record<DeliveryBucket, number>;
  for (const g of groups) counts[bucketOf(g.status)] += g._count._all;
  return {
    counts, total, page, pages: Math.max(1, Math.ceil(total / PAGE)),
    rows: deliveries.map((d) => ({
      id: d.id, trackingNumber: d.trackingNumber, status: d.status, statusLabel: statusLabel(d.status), bucket: bucketOf(d.status),
      customerName: d.customerName, customerContact: d.customerContact, pickupAddress: d.pickupAddress, deliveryAddress: d.deliveryAddress,
      packageDescription: d.packageDescription, weightKg: d.weightKg, serviceType: d.serviceType, total: d.totalAmount,
      paid: d.CustomerOrders[0]?.paymentStatus === "COMPLETED", paymentOption: d.CustomerOrders[0]?.paymentOption || null,
      driver: d.riderName, vehicle: d.vehicle?.registration || null,
      scheduledFor: d.scheduledFor?.toISOString() || null, createdAt: d.createdAt.toISOString(),
      unread: ((d.messages || []) as unknown as ShipmentMessage[]).filter((m) => m.to === "TEAM" && !m.seen).length,
    })),
  };
}
