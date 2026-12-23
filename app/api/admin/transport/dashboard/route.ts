import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

    export const GET = withApiHandler(
      async (_req, context) => {
        try {
          const companyId = context.companyId;
          if (!companyId) {
            return json({ success: false, message: "companyId required" }, 400);
          }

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

            const responseData = {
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

      return json({
          success: true,
          data: responseData,
        });
      } catch (error) {
        console.error("[TRANSPORT_DASHBOARD_GET_ERROR]", error);
        return json({ success: false, message: "Failed to fetch transport dashboard" }, 500);
      }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"] }
);
