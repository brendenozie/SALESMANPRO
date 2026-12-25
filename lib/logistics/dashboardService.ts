import prisma from "@/server/db/prismadb";
import {
  AWAITING_ASSIGNMENT,
  AWAITING_PICKUP,
  IN_TRANSIT,
  DELIVERED,
  FAILED,
  NEEDS_ATTENTION,
  CANCELLED,
  RETURNED,
  DRIVER_BUSY,
  OPEN,
  bucketOf,
  successRate,
} from "@/lib/logistics/deliveryStatusGroups";
import { isUnset } from "@/lib/isUnset";

/**
 * Delivery & Logistics operations control-centre data.
 *
 * Design rules:
 *  - Every figure is derived from tenant-scoped records (companyId on every query).
 *  - A failed query never silently becomes 0: it is recorded in `unavailable` and the UI
 *    renders "Unavailable" for that section instead of a misleading zero.
 *  - Only summaries/aggregates are loaded; lists are capped (take ≤ 10).
 *  - Status buckets come from lib/logistics/deliveryStatusGroups (single definition).
 */

const OVERDUE_GRACE_MINUTES = 60;
const STALE_TRANSIT_HOURS = 24;
const DAY_MS = 86_400_000;

/** Operational day boundaries in the business timezone (defaults to East Africa Time). */
export function dayBoundsInTimeZone(timeZone: string, ref = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(ref);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offsetMs = asUtc - Math.floor(ref.getTime() / 1000) * 1000;
  const start = new Date(Date.UTC(get("year"), get("month") - 1, get("day")) - offsetMs);
  return { start, end: new Date(start.getTime() + DAY_MS - 1), offsetMs };
}

type Section =
  | "operations"
  | "exceptions"
  | "queue"
  | "fleet"
  | "finance"
  | "trend"
  | "routes"
  | "activity"
  | "marketplace";

export interface LogisticsDashboardPayload {
  generatedAt: string;
  timeZone: string;
  currency: string;
  mode: "delivery" | "logistics";
  unavailable: Section[];
  operations: {
    awaitingAssignment: number;
    awaitingPickup: number;
    inTransit: number;
    deliveredToday: number;
    failedOpen: number;
    needsAttention: number;
    overdueDispatch: number;
    staleInTransit: number;
    scheduledToday: number;
    cancelled7d: number;
    returned30d: number;
    totalAllTime: number;
  } | null;
  performance30d: {
    delivered: number;
    failed: number;
    cancelled: number;
    successRate: number | null;
  } | null;
  exceptions: Array<{
    id: string;
    trackingNumber: string;
    customerName: string | null;
    status: string;
    reason: "failed" | "attention" | "overdue_dispatch" | "stale_transit";
    since: string;
    riderName: string | null;
  }>;
  dispatchQueue: Array<{
    id: string;
    trackingNumber: string;
    customerName: string | null;
    deliveryAddress: string | null;
    status: string;
    scheduledFor: string | null;
    createdAt: string;
    deliveryFee: number | null;
  }>;
  fleet: {
    driversActive: number;
    driversBusy: number;
    driversAvailable: number;
    driversSuspendedOrInactive: number;
    vehiclesActive: number;
    vehiclesMaintenance: number;
    vehiclesInactive: number;
    maintenanceOverdue: number;
    licencesExpiring30d: number;
    topDrivers: Array<{ id: string; name: string; delivered: number; failed: number; open: number; successRate: number | null }>;
  } | null;
  marketplace: { searching: number; assigned: number; completed30d: number } | null;
  finance30d: {
    deliveryFeesEarned: number; // deliveryFee on deliveries that reached DELIVERED/COMPLETED
    orderFeesBilled: number; // CustomerOrder.deliveryFee, non-void orders
    orderFeesCollected: number; // CustomerOrder.deliveryFee where paymentStatus = COMPLETED
    orderFeesOutstanding: number;
    marketplaceRiderFees: number; // DeliveryAssignment.agreedFee (completed)
    fuelCost: number;
    maintenanceCost: number;
    netAfterDirectCosts: number; // collected - rider fees - fuel - maintenance
  } | null;
  trend14d: Array<{ date: string; booked: number; delivered: number; failed: number }> | null;
  routes: Array<{ id: string; name: string; total: number; delivered: number; failed: number; open: number; successRate: number | null }> | null;
  zones: Array<{ zone: string; total: number; open: number; failed: number; delivered: number; successRate: number | null }> | null;
  activity: Array<{ id: string; trackingNumber: string; status: string | null; note: string | null; at: string }>;
}

export async function getLogisticsControlCentreData(
  companyId: string,
  modeHint?: string
): Promise<LogisticsDashboardPayload> {
  const timeZone = process.env.LOGISTICS_TIMEZONE || "Africa/Nairobi";
  const now = new Date();
  const { start: todayStart, end: todayEnd, offsetMs } = dayBoundsInTimeZone(timeZone, now);
  const d7 = new Date(now.getTime() - 7 * DAY_MS);
  const d14 = new Date(todayStart.getTime() - 13 * DAY_MS);
  const d30 = new Date(now.getTime() - 30 * DAY_MS);
  const overdueCutoff = new Date(now.getTime() - OVERDUE_GRACE_MINUTES * 60_000);
  const staleCutoff = new Date(now.getTime() - STALE_TRANSIT_HOURS * 3_600_000);

  const unavailable = new Set<Section>();
  const safe = async <T>(section: Section, p: Promise<T>): Promise<T | null> => {
    try {
      return await p;
    } catch (err: any) {
      console.error(`[logistics-dashboard] ${section} query failed:`, err?.message || err);
      unavailable.add(section);
      return null;
    }
  };

  const scope = { companyId };
  // DeliveryTracking.deliveryId is stored as text and Delivery.id as an ObjectId, so the database cannot filter one
  // by the other: `delivery: { companyId }` matches nothing. The company's delivery ids are looked up first.
  const idsOf = async (where: object, take: number) =>
    (await prisma.delivery.findMany({ where: { ...scope, ...where }, select: { id: true }, orderBy: { createdAt: "desc" }, take })).map((d) => d.id);

  const [
    company,
    statusGroups,
    scheduledToday,
    deliveredTodayEvents,
    overdueDispatch,
    staleInTransit,
    cancelled7d,
    returned30d,
    perf30,
    exceptionRows,
    overdueRows,
    staleRows,
    queueRows,
    drivers,
    busyDriverRows,
    vehicleGroups,
    maintenanceOverdue,
    driverPerf,
    deliveredFees,
    orderFeeGroups,
    riderFees,
    fuel,
    maintenanceCost,
    trendRows,
    zoneRows,
    routeGroups,
    activityRows,
    marketplaceGroups,
    marketplaceCompleted,
  ] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }).catch(() => null),
    safe("operations", prisma.delivery.groupBy({ by: ["status"], where: scope, _count: { _all: true } })),
    safe("operations", prisma.delivery.count({ where: { ...scope, scheduledFor: { gte: todayStart, lte: todayEnd } } })),
    // A delivery's completion moment is recorded as a DeliveryTracking event (Delivery has no deliveredAt).
    safe(
      "operations",
      idsOf({ status: { in: DELIVERED } }, 5000).then((ids) =>
        prisma.deliveryTracking.findMany({
          where: { status: { in: DELIVERED }, recordedAt: { gte: todayStart, lte: todayEnd }, deliveryId: { in: ids } },
          select: { deliveryId: true },
          distinct: ["deliveryId"],
        })
      )
    ),
    safe(
      "operations",
      prisma.delivery.count({
        where: { ...scope, status: { in: [...AWAITING_ASSIGNMENT, ...AWAITING_PICKUP] }, scheduledFor: { lt: overdueCutoff } },
      })
    ),
    safe(
      "operations",
      prisma.delivery.count({ where: { ...scope, status: { in: IN_TRANSIT }, scheduledFor: { lt: staleCutoff } } })
    ),
    safe("operations", prisma.delivery.count({ where: { ...scope, status: { in: CANCELLED }, createdAt: { gte: d7 } } })),
    safe("operations", prisma.delivery.count({ where: { ...scope, status: { in: RETURNED }, createdAt: { gte: d30 } } })),
    safe(
      "operations",
      prisma.delivery.groupBy({ by: ["status"], where: { ...scope, createdAt: { gte: d30 } }, _count: { _all: true } })
    ),
    safe(
      "exceptions",
      prisma.delivery.findMany({
        where: { ...scope, status: { in: [...FAILED, ...NEEDS_ATTENTION] } },
        select: { id: true, trackingNumber: true, customerName: true, status: true, createdAt: true, riderName: true },
        orderBy: { createdAt: "asc" },
        take: 8,
      })
    ),
    safe(
      "exceptions",
      prisma.delivery.findMany({
        where: { ...scope, status: { in: [...AWAITING_ASSIGNMENT, ...AWAITING_PICKUP] }, scheduledFor: { lt: overdueCutoff } },
        select: { id: true, trackingNumber: true, customerName: true, status: true, scheduledFor: true, riderName: true },
        orderBy: { scheduledFor: "asc" },
        take: 8,
      })
    ),
    safe(
      "exceptions",
      prisma.delivery.findMany({
        where: { ...scope, status: { in: IN_TRANSIT }, scheduledFor: { lt: staleCutoff } },
        select: { id: true, trackingNumber: true, customerName: true, status: true, scheduledFor: true, riderName: true },
        orderBy: { scheduledFor: "asc" },
        take: 5,
      })
    ),
    safe(
      "queue",
      prisma.delivery.findMany({
        where: { ...scope, status: { in: AWAITING_ASSIGNMENT }, AND: [isUnset("riderId"), isUnset("driverProfileId")] },
        select: {
          id: true,
          trackingNumber: true,
          customerName: true,
          deliveryAddress: true,
          status: true,
          scheduledFor: true,
          createdAt: true,
          deliveryFee: true,
        },
        orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
        take: 8,
      })
    ),
    safe(
      "fleet",
      prisma.transportDriver.findMany({
        where: scope,
        select: { id: true, status: true, licenseExpiry: true, user: { select: { name: true } } },
        take: 1000,
      })
    ),
    safe(
      "fleet",
      prisma.delivery.groupBy({
        by: ["driverProfileId"],
        where: { ...scope, status: { in: DRIVER_BUSY }, driverProfileId: { not: null } },
        _count: { _all: true },
      })
    ),
    safe("fleet", prisma.transportVehicle.groupBy({ by: ["status"], where: scope, _count: { _all: true } })),
    safe(
      "fleet",
      prisma.transportMaintenance.count({
        where: { status: "SCHEDULED" as any, scheduledDate: { lt: now }, vehicle: scope },
      })
    ),
    safe(
      "fleet",
      prisma.delivery.groupBy({
        by: ["driverProfileId", "status"],
        where: { ...scope, driverProfileId: { not: null }, createdAt: { gte: d30 } },
        _count: { _all: true },
      })
    ),
    safe(
      "finance",
      prisma.delivery.aggregate({
        where: { ...scope, status: { in: DELIVERED }, createdAt: { gte: d30 } },
        _sum: { deliveryFee: true },
      })
    ),
    safe(
      "finance",
      prisma.customerOrder.groupBy({
        by: ["paymentStatus"],
        where: { ...scope, delivery: true, status: { not: "CANCELLED" as any }, createdAt: { gte: d30 } },
        _sum: { deliveryFee: true },
      })
    ),
    safe(
      "finance",
      prisma.deliveryAssignment.aggregate({
        where: { status: "COMPLETED", deliveryRequest: scope, deliveryConfirmedAt: { gte: d30 } },
        _sum: { agreedFee: true },
      })
    ),
    safe(
      "finance",
      prisma.transportFuelLog.aggregate({ where: { vehicle: scope, date: { gte: d30 } }, _sum: { cost: true } })
    ),
    safe(
      "finance",
      prisma.transportMaintenance.aggregate({
        where: { vehicle: scope, status: "COMPLETED" as any, completedDate: { gte: d30 } },
        _sum: { cost: true },
      })
    ),
    safe(
      "trend",
      prisma.delivery.findMany({
        where: { ...scope, createdAt: { gte: d14 } },
        select: { createdAt: true, status: true },
        take: 20000,
      })
    ),
    safe(
      "routes",
      prisma.delivery.findMany({
        where: { ...scope, createdAt: { gte: d30 }, deliveryAddress: { not: null } },
        select: { deliveryAddress: true, status: true },
        take: 5000,
      })
    ),
    safe(
      "routes",
      prisma.delivery.groupBy({
        by: ["routeId", "status"],
        where: { ...scope, routeId: { not: null }, createdAt: { gte: d30 } },
        _count: { _all: true },
      })
    ),
    safe(
      "activity",
      idsOf({}, 1000).then((ids) => prisma.deliveryTracking.findMany({
        where: { deliveryId: { in: ids } },
        select: { id: true, status: true, note: true, recordedAt: true, delivery: { select: { trackingNumber: true } } },
        orderBy: { recordedAt: "desc" },
        take: 10,
      }))
    ),
    safe(
      "marketplace",
      prisma.deliveryRequest.groupBy({ by: ["status"], where: { ...scope, createdAt: { gte: d30 } }, _count: { _all: true } })
    ),
    safe(
      "marketplace",
      prisma.deliveryAssignment.count({ where: { status: "COMPLETED", deliveryRequest: scope, deliveryConfirmedAt: { gte: d30 } } })
    ),
  ]);

  // ---------- Operations ----------
  const countIn = (rows: Array<{ status: any; _count: { _all: number } }> | null, set: readonly string[]) =>
    (rows || []).filter((r) => set.includes(r.status)).reduce((s, r) => s + r._count._all, 0);

  const operations =
    statusGroups && !unavailable.has("operations")
      ? {
          awaitingAssignment: countIn(statusGroups, AWAITING_ASSIGNMENT),
          awaitingPickup: countIn(statusGroups, AWAITING_PICKUP),
          inTransit: countIn(statusGroups, IN_TRANSIT),
          deliveredToday: deliveredTodayEvents?.length ?? 0,
          failedOpen: countIn(statusGroups, FAILED),
          needsAttention: countIn(statusGroups, NEEDS_ATTENTION),
          overdueDispatch: overdueDispatch ?? 0,
          staleInTransit: staleInTransit ?? 0,
          scheduledToday: scheduledToday ?? 0,
          cancelled7d: cancelled7d ?? 0,
          returned30d: returned30d ?? 0,
          totalAllTime: statusGroups.reduce((s, r) => s + r._count._all, 0),
        }
      : null;

  const perfDelivered = countIn(perf30, DELIVERED);
  const perfFailed = countIn(perf30, FAILED);
  const performance30d = perf30
    ? {
        delivered: perfDelivered,
        failed: perfFailed,
        cancelled: countIn(perf30, CANCELLED),
        successRate: successRate(perfDelivered, perfFailed),
      }
    : null;

  // ---------- Exceptions (failed / on hold first, then overdue, then stale) ----------
  const exceptions: LogisticsDashboardPayload["exceptions"] = [];
  for (const r of exceptionRows || []) {
    exceptions.push({
      id: r.id,
      trackingNumber: r.trackingNumber,
      customerName: r.customerName,
      status: r.status,
      reason: FAILED.includes(r.status) ? "failed" : "attention",
      since: r.createdAt.toISOString(),
      riderName: r.riderName,
    });
  }
  for (const r of overdueRows || []) {
    exceptions.push({
      id: r.id,
      trackingNumber: r.trackingNumber,
      customerName: r.customerName,
      status: r.status,
      reason: "overdue_dispatch",
      since: (r.scheduledFor || now).toISOString(),
      riderName: r.riderName,
    });
  }
  for (const r of staleRows || []) {
    exceptions.push({
      id: r.id,
      trackingNumber: r.trackingNumber,
      customerName: r.customerName,
      status: r.status,
      reason: "stale_transit",
      since: (r.scheduledFor || now).toISOString(),
      riderName: r.riderName,
    });
  }

  // ---------- Fleet ----------
  let fleet: LogisticsDashboardPayload["fleet"] = null;
  if (drivers && !unavailable.has("fleet")) {
    const busyIds = new Set((busyDriverRows || []).map((r) => r.driverProfileId as string));
    const activeDrivers = drivers.filter((d) => String(d.status).toUpperCase() === "ACTIVE");
    const driversBusy = activeDrivers.filter((d) => busyIds.has(d.id)).length;
    const vCount = (s: string) => (vehicleGroups || []).filter((g) => g.status === s).reduce((a, g) => a + g._count._all, 0);

    const perDriver = new Map<string, { delivered: number; failed: number; open: number }>();
    for (const row of driverPerf || []) {
      const key = row.driverProfileId as string;
      const s = perDriver.get(key) || { delivered: 0, failed: 0, open: 0 };
      if (DELIVERED.includes(row.status)) s.delivered += row._count._all;
      else if (FAILED.includes(row.status)) s.failed += row._count._all;
      else if (OPEN.includes(row.status)) s.open += row._count._all;
      perDriver.set(key, s);
    }
    const nameOf = new Map(drivers.map((d) => [d.id, d.user?.name || "Driver"]));
    const topDrivers = Array.from(perDriver.entries())
      .map(([id, s]) => ({ id, name: nameOf.get(id) || "Driver", ...s, successRate: successRate(s.delivered, s.failed) }))
      .sort((a, b) => b.delivered - a.delivered)
      .slice(0, 5);

    fleet = {
      driversActive: activeDrivers.length,
      driversBusy,
      driversAvailable: activeDrivers.length - driversBusy,
      driversSuspendedOrInactive: drivers.length - activeDrivers.length,
      vehiclesActive: vCount("ACTIVE"),
      vehiclesMaintenance: vCount("MAINTENANCE"),
      vehiclesInactive: vCount("INACTIVE") + vCount("RETIRED"),
      maintenanceOverdue: maintenanceOverdue ?? 0,
      licencesExpiring30d: drivers.filter(
        (d) => d.licenseExpiry && d.licenseExpiry.getTime() - now.getTime() < 30 * DAY_MS
      ).length,
      topDrivers,
    };
  }

  // ---------- Marketplace riders (Ghuba) ----------
  const marketplace =
    marketplaceGroups && !unavailable.has("marketplace")
      ? {
          searching: marketplaceGroups
            .filter((g) => ["SEARCHING_FOR_RIDER", "OFFERED", "BIDDING"].includes(String(g.status)))
            .reduce((s, g) => s + g._count._all, 0),
          assigned: marketplaceGroups
            .filter((g) => ["ASSIGNED", "RIDER_ASSIGNED", "PICKED_UP", "IN_TRANSIT"].includes(String(g.status)))
            .reduce((s, g) => s + g._count._all, 0),
          completed30d: marketplaceCompleted ?? 0,
        }
      : null;

  // ---------- Finance (never estimated; each figure has an explicit source) ----------
  let finance30d: LogisticsDashboardPayload["finance30d"] = null;
  if (!unavailable.has("finance")) {
    const byPay = (statuses: string[]) =>
      (orderFeeGroups || [])
        .filter((g) => statuses.includes(String(g.paymentStatus)))
        .reduce((s, g) => s + Number(g._sum.deliveryFee || 0), 0);
    const orderFeesCollected = byPay(["COMPLETED"]);
    const orderFeesOutstanding = byPay(["PENDING", "INITIATED", "PROCESSING", "FAILED"]);
    const orderFeesBilled = orderFeesCollected + orderFeesOutstanding + byPay(["PARTIALLY_REFUNDED"]);
    const marketplaceRiderFees = Number(riderFees?._sum.agreedFee || 0);
    const fuelCost = Number(fuel?._sum.cost || 0);
    const maint = Number(maintenanceCost?._sum.cost || 0);
    finance30d = {
      deliveryFeesEarned: Number(deliveredFees?._sum.deliveryFee || 0),
      orderFeesBilled,
      orderFeesCollected,
      orderFeesOutstanding,
      marketplaceRiderFees,
      fuelCost,
      maintenanceCost: maint,
      netAfterDirectCosts: orderFeesCollected - marketplaceRiderFees - fuelCost - maint,
    };
  }

  // ---------- 14-day trend (bucketed in business timezone, by booking date) ----------
  let trend14d: LogisticsDashboardPayload["trend14d"] = null;
  if (trendRows) {
    const days: Array<{ date: string; booked: number; delivered: number; failed: number }> = [];
    const index = new Map<string, number>();
    for (let i = 0; i < 14; i++) {
      const dayStart = new Date(d14.getTime() + i * DAY_MS);
      const key = new Date(dayStart.getTime() + offsetMs).toISOString().slice(0, 10);
      index.set(key, days.length);
      days.push({ date: key, booked: 0, delivered: 0, failed: 0 });
    }
    for (const r of trendRows) {
      const key = new Date(r.createdAt.getTime() + offsetMs).toISOString().slice(0, 10);
      const i = index.get(key);
      if (i === undefined) continue;
      days[i].booked += 1;
      const b = bucketOf(r.status);
      if (b === "delivered") days[i].delivered += 1;
      else if (b === "failed") days[i].failed += 1;
    }
    trend14d = days;
  }

  // ---------- Routes / zones (only when route data exists) ----------
  let routes: LogisticsDashboardPayload["routes"] = null;
  if (routeGroups) {
    const agg = new Map<string, { total: number; delivered: number; failed: number; open: number }>();
    for (const g of routeGroups) {
      const key = g.routeId as string;
      const s = agg.get(key) || { total: 0, delivered: 0, failed: 0, open: 0 };
      s.total += g._count._all;
      if (DELIVERED.includes(g.status)) s.delivered += g._count._all;
      else if (FAILED.includes(g.status)) s.failed += g._count._all;
      else if (OPEN.includes(g.status)) s.open += g._count._all;
      agg.set(key, s);
    }
    const ids = Array.from(agg.keys());
    const routeNames = ids.length
      ? await prisma.transportRoute
          .findMany({ where: { id: { in: ids }, companyId }, select: { id: true, name: true, startPoint: true, endPoint: true } })
          .catch(() => [])
      : [];
    const nameMap = new Map(routeNames.map((r) => [r.id, r.name || `${r.startPoint} → ${r.endPoint}`]));
    routes = ids
      .filter((id) => nameMap.has(id))
      .map((id) => {
        const s = agg.get(id)!;
        return { id, name: nameMap.get(id)!, ...s, successRate: successRate(s.delivered, s.failed) };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }

  // ---------- Zones / High-demand & Bottleneck Areas (30d) ----------
  let zones: LogisticsDashboardPayload["zones"] = null;
  if (zoneRows) {
    const zAgg = new Map<string, { total: number; open: number; failed: number; delivered: number }>();
    for (const r of zoneRows) {
      const raw = (r.deliveryAddress || "").trim();
      if (!raw) continue;
      const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
      const zoneName = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
      if (!zoneName) continue;
      const s = zAgg.get(zoneName) || { total: 0, open: 0, failed: 0, delivered: 0 };
      s.total += 1;
      if (DELIVERED.includes(r.status)) s.delivered += 1;
      else if (FAILED.includes(r.status)) s.failed += 1;
      else if (OPEN.includes(r.status)) s.open += 1;
      zAgg.set(zoneName, s);
    }
    zones = Array.from(zAgg.entries())
      .map(([zone, s]) => ({ zone, ...s, successRate: successRate(s.delivered, s.failed) }))
      .sort((a, b) => b.total - a.total || (b.open + b.failed) - (a.open + a.failed))
      .slice(0, 6);
  }

  return {
    generatedAt: now.toISOString(),
    timeZone,
    currency: company?.currency || "KES",
    mode: (modeHint || "").toLowerCase().includes("delivery") ? "delivery" : "logistics",
    unavailable: Array.from(unavailable),
    operations,
    performance30d,
    exceptions: exceptions.slice(0, 10),
    dispatchQueue: (queueRows || []).map((r) => ({
      id: r.id,
      trackingNumber: r.trackingNumber,
      customerName: r.customerName,
      deliveryAddress: r.deliveryAddress,
      status: r.status,
      scheduledFor: r.scheduledFor ? r.scheduledFor.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      deliveryFee: r.deliveryFee,
    })),
    fleet,
    marketplace,
    finance30d,
    trend14d,
    routes,
    zones,
    activity: (activityRows || []).map((a) => ({
      id: a.id,
      trackingNumber: a.delivery?.trackingNumber || "—",
      status: a.status,
      note: a.note,
      at: a.recordedAt.toISOString(),
    })),
  };
}
