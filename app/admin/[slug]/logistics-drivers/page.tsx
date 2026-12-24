import React from "react";
import DriversClient from "./DriversClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

/**
 * Driver roster with REAL per-driver delivery performance.
 *
 * Previously this page fetched `/api/admin/drivers` with a relative URL from a Server
 * Component (which throws in Node) and read `rawData.data` while the API returns
 * `{ drivers }`, so it always rendered an empty list. It now queries Prisma directly,
 * scoped to the company already authorized by the admin layout.
 */
export type Driver = {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  licenseNo: string;
  licenseExpiry: string | null;
  loginCode: string | null;
  status: string; // ACTIVE | SUSPENDED | INACTIVE
  activeDeliveries: number;
  completedDeliveries: number;
  failedDeliveries: number;
  /** completed / (completed + failed); null when the driver has no decided deliveries */
  successRate: number | null;
  lastDeliveryAt: string | null;
};

const ACTIVE_STATUSES = [
  "DRIVER_ASSIGNED",
  "ASSIGNED",
  "RIDER_ASSIGNED",
  "DRIVER_EN_ROUTE_TO_PICKUP",
  "RIDER_EN_ROUTE_TO_PICKUP",
  "ARRIVED_AT_PICKUP",
  "PICKED_UP",
  "ORDER_COLLECTED",
  "IN_TRANSIT",
  "INPROGRESS",
  "OUT_FOR_DELIVERY",
  "ARRIVED_AT_DESTINATION",
  "ARRIVED_AT_DROPOFF",
];
const DONE_STATUSES = ["DELIVERED", "COMPLETED"];
const FAILED_STATUSES = ["FAILED", "FAILED_PICKUP", "FAILED_DELIVERY"];

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DriversPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "logistics-drivers");
  const companyId = company.id;

  let loadError: string | null = null;
  let drivers: Driver[] = [];

  try {
    const [transportDrivers, grouped, lastDeliveries] = await Promise.all([
      prisma.transportDriver.findMany({
        where: { companyId },
        include: { user: { select: { id: true, name: true, email: true, phone: true } } },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      prisma.delivery.groupBy({
        by: ["driverProfileId", "status"],
        where: { companyId, driverProfileId: { not: null } },
        _count: { _all: true },
      }),
      prisma.delivery.groupBy({
        by: ["driverProfileId"],
        where: { companyId, driverProfileId: { not: null } },
        _max: { createdAt: true },
      }),
    ]);

    const stats = new Map<string, { active: number; done: number; failed: number }>();
    for (const row of grouped) {
      const key = row.driverProfileId as string;
      const s = stats.get(key) || { active: 0, done: 0, failed: 0 };
      const n = row._count._all;
      if (ACTIVE_STATUSES.includes(row.status)) s.active += n;
      else if (DONE_STATUSES.includes(row.status)) s.done += n;
      else if (FAILED_STATUSES.includes(row.status)) s.failed += n;
      stats.set(key, s);
    }
    const lastMap = new Map(
      lastDeliveries.map((r) => [r.driverProfileId as string, r._max.createdAt])
    );

    drivers = transportDrivers.map((td) => {
      const s = stats.get(td.id) || { active: 0, done: 0, failed: 0 };
      const decided = s.done + s.failed;
      const last = lastMap.get(td.id);
      return {
        id: td.id,
        userId: td.userId,
        name: td.user?.name || "Unnamed driver",
        email: td.user?.email || null,
        phone: (td.user as any)?.phone || null,
        licenseNo: td.licenseNo,
        licenseExpiry: td.licenseExpiry ? td.licenseExpiry.toISOString() : null,
        loginCode: td.loginCode || null,
        status: String(td.status || "ACTIVE").toUpperCase(),
        activeDeliveries: s.active,
        completedDeliveries: s.done,
        failedDeliveries: s.failed,
        successRate: decided > 0 ? Math.round((s.done / decided) * 100) : null,
        lastDeliveryAt: last ? last.toISOString() : null,
      };
    });
  } catch (err: any) {
    console.error("[LogisticsDriversPage] failed to load drivers", err?.message);
    loadError = "Driver data could not be loaded. Please retry.";
  }

  return <DriversClient slug={company.slug || slug} drivers={drivers} loadError={loadError} />;
}
