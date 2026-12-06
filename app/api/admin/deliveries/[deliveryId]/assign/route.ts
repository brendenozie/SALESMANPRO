import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus, isValidTransition } from "@/lib/delivery-lifecycle";
import { assertTenantAssignees, invalidateLogisticsDashboardCache, lifecycleErrorStatus } from "@/lib/logistics/tenantGuards";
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
      if (!parsed.success) {
      return parsed.response;
    }

      const { riderId, vehicleId, routeId, driverProfileId, scheduledFor, note } = parsed.data;

      const delivery = await prisma.delivery.findFirst({
        where: { id: deliveryId, companyId },
      });

      if (!delivery) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      // Validate the state machine BEFORE mutating anything (prevents half-applied assignments)
      if (delivery.status !== "DRIVER_ASSIGNED" && !isValidTransition(delivery.status, "DRIVER_ASSIGNED")) {
        return json(
          { success: false, message: `Cannot assign a driver while delivery is ${delivery.status}` },
          409
        );
      }

      let scheduledDate: Date | undefined;
      if (scheduledFor) {
        scheduledDate = new Date(scheduledFor);
        if (Number.isNaN(scheduledDate.getTime())) {
          return json({ success: false, message: "Invalid scheduledFor date" }, 400);
        }
      }

      // Tenant isolation: rider, driver and route must belong to this company
      const guard = await assertTenantAssignees(companyId, { riderId, routeId, driverProfileId });
      if (!guard.ok) {
        return json({ success: false, message: guard.message }, guard.status);
      }

      if (vehicleId) {
        const veh = await prisma.transportVehicle.findFirst({
          where: { id: vehicleId, companyId: delivery.companyId },
          select: { id: true, status: true },
        });
        if (!veh) {
          return json({ success: false, message: "Vehicle not found for this company" }, 404);
        }
        if (veh.status !== "ACTIVE") {
          return json({ success: false, message: `Vehicle is ${veh.status} and cannot be assigned` }, 400);
        }
      }

      let resolvedRiderId = riderId || null;
      let resolvedRiderName: string | null = null;

      if (resolvedRiderId) {
        resolvedRiderName = guard.riderName;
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
          scheduledFor: scheduledDate,
        },
      });

      const updated = await transitionDeliveryStatus({
        deliveryId,
        nextStatus: "DRIVER_ASSIGNED",
        actorId: context.user!.id,
        actorName: context.user?.name || "Administrator",
        note: note || `Driver ${resolvedRiderName || "assigned"} allocated to delivery.`,
      });

      await invalidateLogisticsDashboardCache(companyId);

      return json({
        success: true,
        message: "Driver and fleet assigned successfully",
        data: updated,
      });
    } catch (error: any) {
      console.error("[DELIVERY_ASSIGN_ERROR]", error);
      const status = lifecycleErrorStatus(error);
      return json(
        { success: false, message: status === 500 ? "Failed to assign delivery" : error.message },
        status
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
