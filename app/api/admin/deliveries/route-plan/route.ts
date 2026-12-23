import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { buildCapacityCheckedRoutePlan, parseLatLng } from "@/lib/dispatch/multiStopPlanner";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const routePlanSchema = z.object({
  vehicleId: objectIdSchema,
  driverProfileId: objectIdSchema.optional().nullable(),
  routeName: z.string().trim().optional(),
  deliveryIds: z.array(objectIdSchema).min(1, "deliveryIds must be a non-empty array").max(200),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json({ success: false, error: "Company ID is required" }, { status: 400 });
      }

      const parsed = await parseJsonBody(req, routePlanSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { vehicleId, driverProfileId, routeName, deliveryIds } = parsed.data;

      const [vehicle, deliveries] = await Promise.all([
        prisma.transportVehicle.findFirst({
          where: { id: vehicleId, companyId },
        }),
        prisma.delivery.findMany({
          where: { id: { in: deliveryIds }, companyId },
          take: 200,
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
    } catch (error) {
      console.error("[ROUTE_PLAN_ERROR]", error);
      return NextResponse.json(
        { success: false, error: "Failed to build route plan" },
        { status: 400 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { vehicleId: "transportVehicle", driverProfileId: "transportDriver", deliveryIds: "delivery", deliveryId: "delivery", routeId: "transportRoute" } }
);
