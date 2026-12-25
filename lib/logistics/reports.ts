/** Figures for the delivery reports page. Counted from records of one company; nothing is estimated. */
import prisma from "@/server/db/prismadb";
import { dayBoundsInTimeZone } from "./dashboardService";
import { DELIVERED, FAILED, successRate } from "./deliveryStatusGroups";
import { loadSettings } from "./shipments";

export const REPORT_DAYS = [7, 30, 90];

export async function getLogisticsReport(companyId: string, days: number) {
  const zone = process.env.LOGISTICS_TIMEZONE || "Africa/Nairobi";
  const since = new Date(dayBoundsInTimeZone(zone).start.getTime() - (days - 1) * 86_400_000);
  const vehicle = { companyId };
  const [shipments, settings, fuel, maintenance] = await Promise.all([
    prisma.delivery.findMany({
      where: { companyId, createdAt: { gte: since } },
      select: {
        id: true, status: true, serviceType: true, totalAmount: true, scheduledFor: true, riderId: true, riderName: true,
        tracking: { where: { status: { in: ["PICKED_UP", "ORDER_COLLECTED", ...DELIVERED, ...FAILED] } }, select: { status: true, recordedAt: true, riderId: true }, orderBy: { recordedAt: "asc" } },
        CustomerOrders: { take: 1, select: { paymentStatus: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20_000,
    }),
    loadSettings(companyId),
    prisma.transportFuelLog.aggregate({ where: { vehicle, date: { gte: since } }, _sum: { cost: true } }),
    prisma.transportMaintenance.aggregate({ where: { vehicle, status: "COMPLETED" as any, completedDate: { gte: since } }, _sum: { cost: true } }),
  ]);
  const exceptions = shipments.length
    ? await prisma.deliveryException.findMany({ where: { createdAt: { gte: since }, deliveryId: { in: shipments.map((s) => s.id) } }, select: { reason: true }, take: 20_000 })
    : [];

  const count = <K,>(map: Map<K, number>, key: K) => map.set(key, (map.get(key) || 0) + 1);
  const statuses = new Map<string, number>();
  const failures = new Map<string, number>();
  const services = new Map<string, { booked: number; billed: number }>();
  const drivers = new Map<string, { name: string; delivered: number; failed: number }>();
  const hours: number[] = [];
  let delivered = 0, failedAttempts = 0, onTime = 0, onTimeOf = 0, billed = 0, collected = 0;
  for (const e of exceptions) count(failures, e.reason);

  for (const s of shipments) {
    count(statuses, s.status as string);
    const amount = s.status === "CANCELLED" ? 0 : Number(s.totalAmount || 0);
    billed += amount;
    if (s.CustomerOrders[0]?.paymentStatus === "COMPLETED") collected += Number(s.totalAmount || 0);
    const service = settings.services.find((x) => x.id === s.serviceType)?.name || (s.serviceType ? s.serviceType : "Other deliveries");
    const row = services.get(service) || { booked: 0, billed: 0 };
    services.set(service, { booked: row.booked + 1, billed: row.billed + amount });

    const attempts = s.tracking.filter((t) => (FAILED as string[]).includes(t.status || "")).length;
    failedAttempts += attempts;
    const isDelivered = DELIVERED.includes(s.status);
    if (s.riderId && (isDelivered || attempts)) {
      const d = drivers.get(s.riderId) || { name: s.riderName || "Driver", delivered: 0, failed: 0 };
      drivers.set(s.riderId, { ...d, delivered: d.delivered + (isDelivered ? 1 : 0), failed: d.failed + attempts });
    }
    if (!isDelivered) continue;
    delivered++;
    const end = s.tracking.find((t) => (DELIVERED as string[]).includes(t.status || ""))?.recordedAt;
    const start = s.tracking.find((t) => t.status === "PICKED_UP" || t.status === "ORDER_COLLECTED")?.recordedAt;
    if (end && start) hours.push((end.getTime() - start.getTime()) / 3_600_000);
    if (end && s.scheduledFor) {
      onTimeOf++;
      if (end <= dayBoundsInTimeZone(zone, s.scheduledFor).end) onTime++;
    }
  }
  hours.sort((a, b) => a - b);
  const median = hours.length ? hours[Math.floor((hours.length - 1) / 2)] : null;
  return {
    booked: shipments.length, delivered, successRate: successRate(delivered, failedAttempts),
    onTimeRate: onTimeOf ? Math.round((onTime / onTimeOf) * 1000) / 10 : null, onTimeOf,
    medianHours: median === null ? null : Math.round(median * 10) / 10,
    billed, collected, fleetCost: Number(fuel._sum.cost || 0) + Number(maintenance._sum.cost || 0),
    statuses: [...statuses].map(([status, n]) => ({ status, count: n })).sort((a, b) => b.count - a.count),
    failures: [...failures].map(([reason, n]) => ({ reason, count: n })).sort((a, b) => b.count - a.count),
    services: [...services].map(([name, s]) => ({ name, ...s })).sort((a, b) => b.booked - a.booked),
    drivers: [...drivers.values()].map((d) => ({ ...d, successRate: successRate(d.delivered, d.failed) })).sort((a, b) => b.delivered - a.delivered).slice(0, 50),
  };
}
