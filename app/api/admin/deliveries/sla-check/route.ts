import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const slaCheckSchema = z.object({
  autoLogIncidents: z.boolean().optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json({ success: false, error: "Company ID is required" }, { status: 400 });
      }

      const parsed = await parseJsonBody(req, slaCheckSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const autoLogIncidents = Boolean(parsed.data.autoLogIncidents);

      const now = Date.now();
      const pickupGraceMs = 30 * 60 * 1000;
      const defaultTransitLimitMs = 4 * 60 * 60 * 1000;

      const activeDeliveries = await prisma.delivery.findMany({
        where: {
          companyId,
          status: {
            in: [
              "CONFIRMED",
              "SCHEDULED",
              "DRIVER_ASSIGNED",
              "ASSIGNED",
              "DRIVER_EN_ROUTE_TO_PICKUP",
              "ARRIVED_AT_PICKUP",
              "PICKED_UP",
              "IN_TRANSIT",
              "INPROGRESS",
              "OUT_FOR_DELIVERY",
            ],
          },
        },
        include: {
          tracking: { orderBy: { recordedAt: "desc" }, take: 1 },
          incidents: { where: { status: { in: ["OPEN", "Under Investigation"] } }, take: 1 },
        },
        take: 200,
      });

      const breaches: Array<{
        deliveryId: string;
        trackingNumber: string;
        status: string;
        breachType: "PICKUP_SLA_BREACH" | "TRANSIT_SLA_BREACH";
        minutesOverdue: number;
        incidentLogged: boolean;
      }> = [];

      for (const del of activeDeliveries) {
        const isPrePickup = [
          "CONFIRMED",
          "SCHEDULED",
          "DRIVER_ASSIGNED",
          "ASSIGNED",
          "DRIVER_EN_ROUTE_TO_PICKUP",
          "ARRIVED_AT_PICKUP",
        ].includes(del.status);

        let breachType: "PICKUP_SLA_BREACH" | "TRANSIT_SLA_BREACH" | null = null;
        let minutesOverdue = 0;

        if (isPrePickup && del.scheduledFor) {
          const deadline = del.scheduledFor.getTime() + pickupGraceMs;
          if (now > deadline) {
            breachType = "PICKUP_SLA_BREACH";
            minutesOverdue = Math.round((now - deadline) / 60000);
          }
        } else if (!isPrePickup) {
          const lastEventAt = del.tracking?.[0]?.recordedAt?.getTime() || del.createdAt.getTime();
          const limitMs = del.estimatedTravelTime
            ? Math.max(60 * 60 * 1000, del.estimatedTravelTime * 1.5 * 60 * 1000)
            : defaultTransitLimitMs;
          if (now - lastEventAt > limitMs) {
            breachType = "TRANSIT_SLA_BREACH";
            minutesOverdue = Math.round((now - (lastEventAt + limitMs)) / 60000);
          }
        }

        if (!breachType) continue;

        let incidentLogged = false;
        if (autoLogIncidents && del.incidents.length === 0) {
          await prisma.transportIncident.create({
            data: {
              companyId,
              deliveryId: del.id,
              vehicleId: del.vehicleId || undefined,
              driverId: del.driverProfileId || undefined,
              type: breachType,
              severity: minutesOverdue > 120 ? "HIGH" : "MEDIUM",
              status: "OPEN",
              notes: `Automated SLA alert: ${breachType} (${minutesOverdue} mins overdue on ${del.trackingNumber})`,
            },
          });
          incidentLogged = true;
        }

        breaches.push({
          deliveryId: del.id,
          trackingNumber: del.trackingNumber,
          status: del.status,
          breachType,
          minutesOverdue,
          incidentLogged,
        });
      }

      return NextResponse.json({
        success: true,
        checkedCount: activeDeliveries.length,
        breachCount: breaches.length,
        breaches,
      });
    } catch (error) {
      console.error("[SLA_CHECK_ERROR]", error);
      return NextResponse.json(
        { success: false, error: "Failed to evaluate SLA breaches" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { deliveryId: "delivery", vehicleId: "transportVehicle", driverId: "transportDriver", driverProfileId: "transportDriver" } }
);
