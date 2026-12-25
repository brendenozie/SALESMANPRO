import { visibleDeliveries, withoutPin } from "@/lib/logistics/staffAccess";
import { isRealProof, PIN_PENDING } from "@/lib/logistics/shipmentView";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { DeliveryStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { assertTenantAssignees, invalidateLogisticsDashboardCache, lifecycleErrorStatus } from "@/lib/logistics/tenantGuards";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// GET /api/admin/deliveries/[deliveryId]
export const GET = withApiHandler(
  async (_req, context) => {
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

      const delivery = await prisma.delivery.findFirst({
        where: { id: deliveryId, companyId, AND: [visibleDeliveries(context)] },
        include: {
          rider: { select: { id: true, name: true, email: true, phone: true } },
          vehicle: true,
          route: true,
          driverProfile: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } },
          CustomerOrders: {
            include: {
              items: { include: { marketplaceListing: true, product: true } },
              invoices: true,
              Payment: true,
            },
          },
          stops: { orderBy: { sequence: "asc" } },
          tracking: { orderBy: { recordedAt: "desc" } },
          proofs: { orderBy: { createdAt: "desc" } },
          incidents: { orderBy: { createdAt: "desc" } },
        } as any,
      });

      if (!delivery) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      const pin = (delivery as any).proofs?.find((p: any) => p.otpCode && p.notes === PIN_PENDING)?.otpCode || null;
      const shown: any = withoutPin(context, delivery as any);
      return json({
        success: true,
        data: { ...shown, handoverOtp: shown === delivery ? pin : null, hasPin: Boolean(pin), proof: shown.proofs?.find((p: any) => isRealProof(p)) || null },
      });
    } catch (error) {
      console.error("[DELIVERY_GET_ID]", error);
      return json({ success: false, message: "Failed to fetch delivery" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage"], companyRecords: { deliveryId: "delivery", vehicleId: "transportVehicle", routeId: "transportRoute" } }
);

// PATCH /api/admin/deliveries/[deliveryId]
export const PATCH = withApiHandler(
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

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      const existingDelivery = await prisma.delivery.findFirst({
        where: { id: deliveryId, companyId },
      });

      if (!existingDelivery) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      // If status is transitioning, use the atomic lifecycle state machine
      const nextStatus =
        typeof body.status === "string" ? body.status.trim().toUpperCase() : undefined;
      if (nextStatus && !(nextStatus in DeliveryStatus)) {
        return json({ success: false, message: `Unknown delivery status: ${body.status}` }, 400);
      }

      // Validate & tenant-scope every attachable FK BEFORE any write
      const objectIdOrEmpty = (v: unknown) => v === undefined || v === null || v === "" || isValidObjectId(String(v));
      if (![body.riderId, body.vehicleId, body.routeId].every(objectIdOrEmpty)) {
        return json({ success: false, message: "Invalid rider, vehicle or route ID" }, 400);
      }
      const guard = await assertTenantAssignees(companyId, {
        riderId: body.riderId || null,
        vehicleId: body.vehicleId || null,
        routeId: body.routeId || null,
      });
      if (!guard.ok) {
        return json({ success: false, message: guard.message }, guard.status);
      }

      const numericFields: Record<string, number> = {};
      for (const key of ["packageValue", "deliveryFee", "weightKg"] as const) {
        if (body[key] !== undefined) {
          const n = Number(body[key]);
          if (!Number.isFinite(n) || n < 0) {
            return json({ success: false, message: `${key} must be a non-negative number` }, 400);
          }
          numericFields[key] = n;
        }
      }
      if (existingDelivery.serviceType && numericFields.deliveryFee !== undefined && numericFields.deliveryFee !== existingDelivery.deliveryFee) {
        return json({ success: false, message: "Send the customer a new price instead of changing the fee here" }, 409);
      }
      let scheduledFor: Date | null | undefined;
      if (body.scheduledFor !== undefined) {
        scheduledFor = body.scheduledFor ? new Date(body.scheduledFor) : null;
        if (scheduledFor && Number.isNaN(scheduledFor.getTime())) {
          return json({ success: false, message: "Invalid scheduledFor date" }, 400);
        }
      }

      if (nextStatus && nextStatus !== existingDelivery.status) {
        await transitionDeliveryStatus({
          deliveryId,
          nextStatus: nextStatus as DeliveryStatus,
          actorId: context.user!.id,
          actorName: context.user?.name || "Administrator",
          note: body.note || body.notes || `Status updated to ${body.status}`,
          lat: body.lat,
          lng: body.lng,
          locationName: body.locationName,
          failureReason: body.failureReason,
          signatureUrl: body.signatureUrl,
          imageUrl: body.imageUrl,
          recipientName: body.recipientName,
          recipientPhone: body.recipientPhone,
        });
      }

      // Update remaining properties
      const updateData: any = {};
      if (body.riderId !== undefined) {
        updateData.riderId = body.riderId || null;
        updateData.riderName = body.riderId && guard.ok ? guard.riderName : null;
      }
      if (body.vehicleId !== undefined) updateData.vehicleId = body.vehicleId || null;
      if (body.routeId !== undefined) updateData.routeId = body.routeId || null;
      if (body.pickupAddress !== undefined) updateData.pickupAddress = body.pickupAddress;
      if (body.deliveryAddress !== undefined) updateData.deliveryAddress = body.deliveryAddress;
      if (body.packageDescription !== undefined) updateData.packageDescription = body.packageDescription;
      Object.assign(updateData, numericFields);
      if (scheduledFor !== undefined) updateData.scheduledFor = scheduledFor;
      if (body.notes !== undefined) updateData.notes = body.notes;
      if (body.deliveryInstructions !== undefined)
        updateData.deliveryInstructions = body.deliveryInstructions;

      const updated = await prisma.delivery.update({
        where: { id: deliveryId },
        data: updateData,
        include: {
          rider: { select: { id: true, name: true } },
          vehicle: true,
          route: true,
        },
      });

      // Sync linked ServiceJobCard stage when delivery completes
      if (nextStatus === "DELIVERED") {
        const notesText = String(updated.notes || existingDelivery.notes || "");
        const match = notesText.match(/jobCardId:([0-9a-fA-F]{24})/);
        if (match && match[1]) {
          const jc = await prisma.serviceJobCard.findFirst({
            where: { id: match[1], companyId },
            select: { id: true, stage: true, auditHistory: true },
          });
          if (jc && jc.stage !== "DELIVERED" && jc.stage !== "COMPLETED" && jc.stage !== "CANCELLED") {
            const prevHist = Array.isArray(jc.auditHistory) ? (jc.auditHistory as any[]) : [];
            await prisma.serviceJobCard.update({
              where: { id: jc.id },
              data: {
                stage: "DELIVERED",
                actualCompletedDate: new Date(),
                auditHistory: [
                  ...prevHist,
                  {
                    actorId: context.user?.id || "SYSTEM",
                    actorRole: context.user?.role || "ADMIN",
                    action: "DELIVERY_COMPLETED",
                    fromStage: jc.stage,
                    toStage: "DELIVERED",
                    deliveryId,
                    timestamp: new Date().toISOString(),
                  },
                ],
              },
            });
          }
        }
      }

      await invalidateLogisticsDashboardCache(companyId);

      return json({
        success: true,
        message: "Delivery updated successfully",
        data: updated,
      });
    } catch (error: any) {
      console.error("[DELIVERY_PATCH_ID]", error);
      const httpStatus = lifecycleErrorStatus(error);
      return json(
        { success: false, message: httpStatus === 500 ? "Failed to update delivery" : error.message },
        httpStatus
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { deliveryId: "delivery", vehicleId: "transportVehicle", routeId: "transportRoute" } }
);

// PUT /api/admin/deliveries/[deliveryId] (alias to PATCH)
export const PUT = PATCH;

// DELETE /api/admin/deliveries/[deliveryId]
export const DELETE = withApiHandler(
  async (_req, context) => {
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

      const existing = await prisma.delivery.findFirst({
        where: { id: deliveryId, companyId },
        include: { CustomerOrders: true },
      });

      if (!existing) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      // Completed / delivered deliveries are financial & audit records: never hard-delete them.
      const PROTECTED = ["DELIVERED", "COMPLETED", "RETURNED", "DISPUTED"];
      if (PROTECTED.includes(existing.status)) {
        return json(
          {
            success: false,
            message: `A ${existing.status} delivery is part of the audit trail and cannot be deleted. Cancel or archive it instead.`,
          },
          409
        );
      }

      if (existing.CustomerOrders.length > 0) {
        await prisma.$transaction([
          prisma.customerOrder.updateMany({
            where: { deliveryId, companyId },
            data: {
              deliveryId: null,
              deliveryStatus: "Unassigned",
            },
          }),
          prisma.deliveryStop.deleteMany({ where: { deliveryId } }),
          prisma.deliveryTracking.deleteMany({ where: { deliveryId } }),
          prisma.deliveryProof.deleteMany({ where: { deliveryId } }),
          prisma.delivery.delete({ where: { id: deliveryId } }),
        ]);
      } else {
        await prisma.$transaction([
          prisma.deliveryStop.deleteMany({ where: { deliveryId } }),
          prisma.deliveryTracking.deleteMany({ where: { deliveryId } }),
          prisma.deliveryProof.deleteMany({ where: { deliveryId } }),
          prisma.delivery.delete({ where: { id: deliveryId } }),
        ]);
      }

      await invalidateLogisticsDashboardCache(companyId);
      return json({ success: true, message: "Delivery deleted successfully" });
    } catch (error) {
      console.error("[DELIVERY_DELETE_ID]", error);
      return json({ success: false, message: "Failed to delete delivery" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { deliveryId: "delivery", vehicleId: "transportVehicle", routeId: "transportRoute" } }
);
