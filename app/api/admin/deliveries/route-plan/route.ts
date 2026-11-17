import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { buildCapacityCheckedRoutePlan, parseLatLng } from "@/lib/dispatch/multiStopPlanner";

export async function POST(req: NextRequest) {
  try {
    const session = await getAuthSession();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { companyId: requestedCompanyId, vehicleId, driverProfileId, routeName, deliveryIds } = body;

    const scope = await resolveAuthorizedCompany(session.user, requestedCompanyId);
    if (!scope.authorized || !scope.companyId) {
      return NextResponse.json({ success: false, error: scope.error || "Forbidden" }, { status: scope.status });
    }
    const companyId = scope.companyId;

    if (!vehicleId || !Array.isArray(deliveryIds) || deliveryIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "vehicleId and non-empty deliveryIds array are required" },
        { status: 400 }
      );
    }

    const [vehicle, deliveries] = await Promise.all([
      prisma.transportVehicle.findFirst({
        where: { id: vehicleId, companyId },
      }),
      prisma.delivery.findMany({
        where: { id: { in: deliveryIds }, companyId },
      }),
    ]);

    if (!vehicle) {
      return NextResponse.json({ success: false, error: "Vehicle not found for this company" }, { status: 404 });
    }
    if (vehicle.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, error: `Vehicle ${vehicle.registration} is ${vehicle.status} and unavailable` },
        { status: 400 }
      );
    }
    if (deliveries.length === 0) {
      return NextResponse.json({ success: false, error: "No matching deliveries found" }, { status: 404 });
    }

    const plan = buildCapacityCheckedRoutePlan({
      vehicleCapacityKg: vehicle.capacity,
      originCoords: parseLatLng(deliveries[0].latlngPickup),
      stops: deliveries.map((d) => ({
        id: d.id,
        trackingNumber: d.trackingNumber,
        customerName: d.customerName,
        customerContact: d.customerContact,
        deliveryAddress: d.deliveryAddress || "Destination",
        weightKg: d.weightKg || d.packageWeightKg || 1,
        coords: parseLatLng(d.latlngDelivery),
        scheduledFor: d.scheduledFor,
      })),
    });

    let resolvedRiderId: string | null = null;
    let resolvedRiderName: string | null = null;
    if (driverProfileId) {
      const driver = await prisma.transportDriver.findFirst({
        where: { id: driverProfileId, companyId },
        include: { user: { select: { id: true, name: true } } },
      });
      if (!driver) {
        return NextResponse.json({ success: false, error: "Driver not found for this company" }, { status: 404 });
      }
      resolvedRiderId = driver.user.id;
      resolvedRiderName = driver.user.name;
    }

    const route = await prisma.$transaction(async (tx) => {
      const createdRoute = await tx.transportRoute.create({
        data: {
          companyId,
          vehicleId: vehicle.id,
          name: routeName || `Route ${new Date().toISOString().slice(0, 10)} (${plan.orderedStops.length} stops)`,
          startPoint: deliveries[0].pickupAddress || "Dispatch Hub",
          endPoint: plan.orderedStops[plan.orderedStops.length - 1].deliveryAddress,
          stops: plan.orderedStops.map((s) => ({
            sequence: s.sequence,
            deliveryId: s.id,
            trackingNumber: s.trackingNumber,
            address: s.deliveryAddress,
            weightKg: s.weightKg,
            legDistanceKm: s.legDistanceKm,
          })),
        },
      });

      await tx.delivery.updateMany({
        where: { id: { in: deliveries.map((d) => d.id) }, companyId },
        data: {
          routeId: createdRoute.id,
          vehicleId: vehicle.id,
          ...(driverProfileId ? { driverProfileId } : {}),
          ...(resolvedRiderId ? { riderId: resolvedRiderId, riderName: resolvedRiderName } : {}),
        },
      });

      return createdRoute;
    });

    return NextResponse.json({
      success: true,
      route,
      plan,
    });
  } catch (error: any) {
    console.error("[ROUTE_PLAN_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to build route plan" },
      { status: 400 }
    );
  }
}
