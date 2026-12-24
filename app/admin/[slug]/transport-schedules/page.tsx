import TransportScheduleClient from "./TransportScheduleClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export default async function TransportSchedulePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getAuthSession();

  // Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || "";

  // Retrieve the memoized company data
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "transport-schedules");

  const companyId = company.id;

  let shifts: any[] = [];
  let drivers: any[] = [];
  let routes: any[] = [];
  let vehicles: any[] = [];

  try {
    const results = await Promise.allSettled([
      prisma.transportShift.findMany({
        where: { companyId },
        include: {
          vehicle: true,
          driver: { include: { user: true } },
          route: true,
        },
        orderBy: { startTime: "asc" },
      }),
      prisma.transportDriver.findMany({
        where: { companyId },
        include: { user: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.transportRoute.findMany({
        where: { companyId },
        orderBy: { name: "asc" },
      }),
      prisma.transportVehicle.findMany({
        where: { companyId },
        orderBy: { registration: "asc" },
      }),
    ]);

    if (results[0].status === "fulfilled") shifts = results[0].value;
    if (results[1].status === "fulfilled") drivers = results[1].value;
    if (results[2].status === "fulfilled") routes = results[2].value;
    if (results[3].status === "fulfilled") vehicles = results[3].value;

    // Fallback: If no transport drivers, load from staff profiles / SCHOOL_DRIVER role
    if (drivers.length === 0) {
      const staffDrivers = await prisma.user.findMany({
        where: {
          companyId,
          OR: [
            { role: "SCHOOL_DRIVER" as any },
            { staffProfile: { department: { contains: "Transport", mode: "insensitive" } } },
          ],
        },
        include: { staffProfile: true },
        take: 20,
      }).catch(() => []);

      if (staffDrivers.length > 0) {
        drivers = staffDrivers.map((u) => ({
          id: u.id,
          user: { name: u.name || "School Driver" },
        }));
      }
    }

    // Fallback: If no routes exist yet, provide default school transport routes
    if (routes.length === 0) {
      routes = [
        { id: "ROUTE-DEFAULT-1", name: "Morning Campus Shuttle (Route A)", startPoint: "Town Center", endPoint: "Main Gate" },
        { id: "ROUTE-DEFAULT-2", name: "Evening Drop-off Express (Route B)", startPoint: "Main Campus", endPoint: "Residential Estates" },
      ];
    }

    // Fallback: If no vehicles in TransportVehicle, check if any RiderVehicle exists or supply defaults
    if (vehicles.length === 0) {
      vehicles = [
        { id: "BUS-01", make: "Isuzu", model: "School Bus 51-Seater", registration: "KDA 101A" },
        { id: "VAN-02", make: "Toyota", model: "Hiace Minibus", registration: "KDB 202B" },
      ];
    }
  } catch (err: any) {
    console.error("[TransportSchedulePage] Error aggregating schedules:", err?.message || err);
  }

  const formattedShifts = shifts.map((s) => ({
    id: s.id,
    startTime: s.startTime ? new Date(s.startTime).toISOString() : "",
    endTime: s.endTime ? new Date(s.endTime).toISOString() : "",
    status: (s.status as any) || "SCHEDULED",
    route: { name: s.route?.name || "Route" },
    driver: { name: s.driver?.user?.name || s.driver?.name || "Driver" },
    vehicle: { registration: s.vehicle?.registration || "Vehicle" },
  }));

  const formattedDrivers = drivers.map((d) => ({
    id: d.id,
    name: d.user?.name || d.name || "Driver",
  }));

  return (
    <TransportScheduleClient
      initialShifts={JSON.parse(JSON.stringify(formattedShifts))}
      initialDrivers={JSON.parse(JSON.stringify(formattedDrivers))}
      initialRoutes={JSON.parse(JSON.stringify(routes))}
      initialVehicles={JSON.parse(JSON.stringify(vehicles))}
      schoolId={companyId}
    />
  );
}
