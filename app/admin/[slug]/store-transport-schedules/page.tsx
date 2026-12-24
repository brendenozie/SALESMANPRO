import TransportScheduleClient from "./TransportScheduleClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export default async function TransportSchedulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "store-transport-schedules");

  const companyId = company.id;
  let initialShifts: any[] = [];
  let initialDrivers: any[] = [];
  let initialRoutes: any[] = [];
  let initialVehicles: any[] = [];

  try {
    const [shifts, drivers, routes, vehicles] = await Promise.all([
      prisma.transportShift.findMany({
        where: { companyId },
        include: {
          route: { select: { id: true, name: true } },
          driver: { include: { user: { select: { name: true } } } },
          vehicle: { select: { id: true, registration: true } },
        },
        orderBy: { startTime: "desc" },
        take: 250,
      }),
      prisma.transportDriver.findMany({
        where: { companyId },
        include: { user: { select: { id: true, name: true, email: true } } },
        take: 250,
      }),
      prisma.transportRoute.findMany({
        where: { companyId },
        select: { id: true, name: true, startPoint: true, endPoint: true },
        take: 250,
      }),
      prisma.transportVehicle.findMany({
        where: { companyId },
        select: { id: true, registration: true, make: true, model: true, status: true },
        take: 250,
      }),
    ]);

    initialShifts = shifts.map((s) => ({
      ...s,
      startTime: s.startTime.toISOString(),
      endTime: s.endTime.toISOString(),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
      driver: s.driver
        ? { ...s.driver, name: s.driver.user?.name || s.driver.licenseNo || "Driver" }
        : { name: "Unassigned" },
    }));
    initialDrivers = drivers.map((d) => ({
      id: d.id,
      name: d.user?.name || d.licenseNo || "Driver",
      status: d.status,
    }));
    initialRoutes = routes;
    initialVehicles = vehicles;
  } catch (err) {
    console.error("[SchedulePage] Failed to load shifts", err);
  }

  return (
    <TransportScheduleClient
      initialShifts={initialShifts}
      initialDrivers={initialDrivers}
      initialRoutes={initialRoutes}
      initialVehicles={initialVehicles}
      schoolId={companyId}
    />
  );
}
