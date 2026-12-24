import IncidentPageClient from "./IncidentPageClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function IncidentPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "transport-incidents");

  const companyId = company.id;

  let initialIncidents: any[] = [];
  let vehicles: any[] = [];
  let drivers: any[] = [];

  try {
    const [incidentRecords, vehicleRecords, driverRecords] = await Promise.all([
      (prisma as any).transportIncident.findMany({
        where: { companyId },
        include: {
          vehicle: { select: { id: true, registration: true, make: true, model: true } },
          driver: { include: { user: { select: { name: true } } } },
        },
        orderBy: { date: "desc" },
      }).catch(() => []),
      prisma.transportVehicle.findMany({
        where: { companyId },
        select: { id: true, registration: true, model: true, make: true },
        orderBy: { registration: "asc" },
      }).catch(() => []),
      prisma.transportDriver.findMany({
        where: { companyId },
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      }).catch(() => []),
    ]);

    vehicles = vehicleRecords;
    drivers = driverRecords.map((d: any) => ({
      id: d.id,
      name: d.user?.name || "Driver",
    }));

    if (incidentRecords.length > 0) {
      initialIncidents = incidentRecords.map((r: any) => ({
        id: r.id,
        date: r.date ? new Date(r.date).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
        bus: r.vehicle?.registration || "Fleet Vehicle",
        type: r.type || "General Incident",
        severity: (r.severity as "High" | "Medium" | "Low") || "Medium",
        status: (r.status as "Under Investigation" | "Resolved" | "Logged") || "Logged",
        driver: r.driver?.user?.name || "Assigned Driver",
        notes: r.notes || "",
        hasVideo: !!r.hasVideo,
        hasPhotos: !!r.hasPhotos,
      }));
    } else {
      // Check maintenance records fallback
      const maintenanceRecords = await prisma.transportMaintenance.findMany({
        where: {
          vehicle: { companyId },
          description: { startsWith: "Incident:" },
        },
        include: {
          vehicle: { select: { id: true, registration: true, make: true, model: true } },
        },
        orderBy: { scheduledDate: "desc" },
      }).catch(() => []);

      initialIncidents = maintenanceRecords.map((r) => {
        let type = "General Incident";
        let driver = "Assigned Driver";
        let severity = "Medium";

        const desc = r.description.replace(/^Incident:\s*/, "");
        const parts = desc.split("|").map((p) => p.trim());
        if (parts[0]) type = parts[0];
        for (const p of parts) {
          if (p.startsWith("Driver:")) driver = p.replace("Driver:", "").trim();
          if (p.startsWith("Severity:")) severity = p.replace("Severity:", "").trim();
        }

        const statusMap: Record<string, string> = {
          SCHEDULED: "Under Investigation",
          IN_PROGRESS: "Under Investigation",
          COMPLETED: "Resolved",
          CANCELLED: "Logged",
        };

        return {
          id: r.id,
          date: r.scheduledDate ? new Date(r.scheduledDate).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
          bus: r.vehicle?.registration || "Fleet Vehicle",
          type,
          severity: (severity as "High" | "Medium" | "Low") || "Medium",
          status: (statusMap[r.status] as any) || "Logged",
          driver,
          notes: r.notes || r.description,
          hasVideo: false,
          hasPhotos: false,
        };
      });
    }

    // Default vehicle options if empty
    if (vehicles.length === 0) {
      vehicles = [
        { id: "BUS-01", registration: "KDA 101A", model: "School Bus 51-Seater", make: "Isuzu" },
        { id: "VAN-02", registration: "KDB 202B", model: "Hiace Minibus", make: "Toyota" },
      ];
    }
  } catch (err: any) {
    console.error("[IncidentPage] Aggregation error:", err?.message || err);
  }

  return (
    <IncidentPageClient
      initialIncidents={JSON.parse(JSON.stringify(initialIncidents))}
      vehicles={JSON.parse(JSON.stringify(vehicles))}
      drivers={JSON.parse(JSON.stringify(drivers))}
      schoolId={companyId}
    />
  );
}
