import TransportDashboard from "../store-transport-reports/TransportDashboard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function LogisticsReportsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "logistics-reports");

  const companyId = company.id;
  let initialData: any = null;

  try {
    const [
      totalVehicles,
      activeVehicles,
      totalDeliveries,
      completedDeliveries,
      fuelLogs,
      incidents,
      maintenanceRecords,
    ] = await Promise.all([
      prisma.transportVehicle.count({ where: { companyId } }),
      prisma.transportVehicle.count({ where: { companyId, status: "ACTIVE" } }),
      prisma.delivery.count({ where: { companyId } }),
      prisma.delivery.count({ where: { companyId, status: { in: ["COMPLETED", "DELIVERED"] } } }),
      prisma.transportFuelLog.findMany({
        where: { vehicle: { companyId } },
        orderBy: { date: "desc" },
        take: 20,
        select: { quantity: true, odometer: true },
      }),
      prisma.transportIncident.findMany({
        where: { companyId },
        orderBy: { date: "desc" },
        include: { vehicle: { select: { registration: true } } },
        take: 10,
      }),
      prisma.transportMaintenance.findMany({
        where: { vehicle: { companyId }, status: "SCHEDULED" },
        include: { vehicle: { select: { registration: true } } },
        take: 10,
      }),
    ]);

    const onTimeRate =
      totalDeliveries > 0 ? `${Math.round((completedDeliveries / totalDeliveries) * 100)}%` : "N/A";

    let avgFuel = "N/A";
    if (fuelLogs.length >= 2) {
      const totalLiters = fuelLogs.reduce((sum, f) => sum + f.quantity, 0);
      const minOdo = Math.min(...fuelLogs.map((f) => f.odometer || 0));
      const maxOdo = Math.max(...fuelLogs.map((f) => f.odometer || 0));
      const diffKm = maxOdo - minOdo;
      if (diffKm > 0 && totalLiters > 0) {
        avgFuel = (diffKm / totalLiters).toFixed(1);
      }
    }

    const alerts = [
      ...incidents
        .filter((i) => i.status !== "Resolved")
        .map((i) => ({
          bus: i.vehicle?.registration || "Fleet Unit",
          issue: `${i.type} (${i.severity} Severity) - ${i.notes || "Incident reported"}`,
        })),
      ...maintenanceRecords.map((m) => ({
        bus: m.vehicle.registration,
        issue: `Scheduled Maintenance: ${m.description}`,
      })),
    ];

    initialData = {
      metrics: {
        activeBuses: `${activeVehicles}/${totalVehicles}`,
        onTimeRate,
        avgFuel,
        safetyIncidents: String(incidents.length),
        healthRate:
          totalVehicles > 0 ? `${Math.round((activeVehicles / totalVehicles) * 100)}%` : "N/A",
      },
      alerts,
    };
  } catch (err) {
    console.error("[LogisticsReportsPage] Failed to load dashboard data", err);
  }

  return <TransportDashboard initialData={initialData} schoolId={companyId} />;
}
