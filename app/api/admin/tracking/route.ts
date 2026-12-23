import { visibleDeliveries } from "@/lib/logistics/staffAccess";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

                // 1. Fetch active deliveries with assigned rider/vehicle
                const activeDeliveries = await prisma.delivery.findMany({
                  where: {
                    companyId,
        AND: [visibleDeliveries(context)],
                    status: {
                      in: [
                        "DRIVER_EN_ROUTE_TO_PICKUP",
                        "ARRIVED_AT_PICKUP",
                        "PICKED_UP",
                        "IN_TRANSIT",
                        "INPROGRESS",
                        "ARRIVED_AT_DESTINATION",
                        "OUT_FOR_DELIVERY",
                      ],
                    },
                  },
          include: {
            vehicle: true,
              rider: { select: { name: true } },
            tracking: { orderBy: { recordedAt: "desc" }, take: 1 },
          },
          take: 200,
      });

          // 2. Fetch fleet vehicles
          const fleetVehicles = await prisma.transportVehicle.findMany({
            where: { companyId },
            include: {
              transportShifts: {
                where: { status: "IN_PROGRESS" },
                include: { driver: { include: { user: { select: { name: true } } } } },
                take: 1,
              },
            },
    take: 200,
      });

  const assets = [];

  // Map active deliveries using genuine telemetry only (no fabricated coordinates)
  for (const del of activeDeliveries) {
    const latest = del.tracking?.[0];
    const isMoving = del.status === "IN_TRANSIT" || del.status === "OUT_FOR_DELIVERY";
    const hasTelemetry = Boolean(latest && (latest.lat !== 0 || latest.lng !== 0));
    assets.push({
      id: del.id,
      assetName: del.vehicle ? `${del.vehicle.registration} (${del.vehicle.model})` : `Courier - ${del.trackingNumber}`,
      driver: del.riderName || del.rider?.name || "Assigned Courier",
      lat: hasTelemetry ? latest!.lat : null,
      lng: hasTelemetry ? latest!.lng : null,
      hasTelemetry,
      status: isMoving ? "Moving" : "Idle",
      heading: latest?.heading ?? 0,
      speed: isMoving ? (latest?.speedKph ?? 0) : 0,
      destination: del.deliveryAddress || "Destination Hub",
      lastUpdatedAt: latest?.recordedAt || del.createdAt,
    });
  }

  // Include fleet vehicles when no active deliveries have telemetry
  if (assets.length === 0) {
    for (const veh of fleetVehicles) {
      const shift = veh.transportShifts?.[0];
      const isOnline = veh.status === "ACTIVE";
      assets.push({
        id: veh.id,
        assetName: `${veh.registration} (${veh.make} ${veh.model})`,
        driver: shift?.driver?.user?.name || "Ready for Assignment",
        lat: null,
        lng: null,
        hasTelemetry: false,
        status: isOnline ? (shift ? "Moving" : "Idle") : "Offline",
        heading: 0,
        speed: 0,
        destination: shift ? "On Scheduled Route" : "Fleet Depot",
        lastUpdatedAt: veh.updatedAt,
      });
    }
  }

  return json({
    success: true,
    data: assets,
  });
    } catch (error: any) {
  console.error("[TRACKING_GET_ERROR]", error);
  return json({ success: false, message: "Failed to fetch tracking assets" }, 500);
}
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage"] }
);
