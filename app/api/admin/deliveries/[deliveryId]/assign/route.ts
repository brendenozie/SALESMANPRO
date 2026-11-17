import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const assignSchema = z.object({
  riderId: objectIdSchema.optional().nullable(),
  vehicleId: objectIdSchema.optional().nullable(),
  routeId: objectIdSchema.optional().nullable(),
  driverProfileId: objectIdSchema.optional().nullable(),
  scheduledFor: z.string().optional().nullable(),
  note: z.string().trim().optional().nullable(),
});

// POST /api/admin/deliveries/[deliveryId]/assign
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Company ID is required" }, 400);
      }

      const resolvedParams = await context.params;
      const deliveryId = resolvedParams?.deliveryId;
      if (!deliveryId || !isValidObjectId(deliveryId)) {
        return json({ success: false, message: "Valid delivery ID is required" }, 400);
      }

      const parsed = await parseJsonBody(req, assignSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { riderId, vehicleId, routeId, driverProfileId, scheduledFor, note } = parsed.data;

      const delivery = await prisma.delivery.findFirst({
        where: { id: deliveryId, companyId },
      });

      if (!delivery) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      if (vehicleId) {
        const veh = await prisma.transportVehicle.findFirst({
          where: { id: vehicleId, companyId: delivery.companyId },
          select: { id: true, status: true },
        });
        if (!veh) {
          return json({ success: false, message: "Vehicle not found for this company" }, 404);
        }
        if (veh.status === "MAINTENANCE" || veh.status === "OUT_OF_SERVICE" || veh.status === "RETIRED") {
          return json({ success: false, message: `Vehicle is ${veh.status} and cannot be assigned` }, 400);
        }
      }

      let resolvedRiderId = riderId || null;
      let resolvedRiderName: string | null = null;

      if (resolvedRiderId) {
        const riderUser = await prisma.user.findUnique({
          where: { id: resolvedRiderId },
          select: { name: true },
        });
        resolvedRiderName = riderUser?.name || null;
      } else if (driverProfileId) {
        const driverRecord = await prisma.transportDriver.findFirst({
          where: { id: driverProfileId, companyId },
          include: { user: { select: { id: true, name: true } } },
        });
        if (driverRecord) {
          resolvedRiderId = driverRecord.user.id;
          resolvedRiderName = driverRecord.user.name;
        }
      }

      await prisma.delivery.update({
        where: { id: deliveryId },
        data: {
          riderId: resolvedRiderId,
          riderName: resolvedRiderName,
          vehicleId: vehicleId || null,
          routeId: routeId || null,
          driverProfileId: driverProfileId || null,
          scheduledFor: scheduledFor ? new Date(scheduledFor) : undefined,
        },
      });

      const updated = await transitionDeliveryStatus({
        deliveryId,
        nextStatus: "DRIVER_ASSIGNED",
        actorId: context.user!.id,
        actorName: context.user?.name || "Administrator",
        note: note || `Driver ${resolvedRiderName || "assigned"} allocated to delivery.`,
      });

      return json({
        success: true,
        message: "Driver and fleet assigned successfully",
        data: updated,
      });
    } catch (error) {
      console.error("[DELIVERY_ASSIGN_ERROR]", error);
      return json({ success: false, message: "Failed to assign delivery" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
