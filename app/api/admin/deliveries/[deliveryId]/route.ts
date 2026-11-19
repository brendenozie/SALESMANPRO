import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { DeliveryStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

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
        where: { id: deliveryId, companyId },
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

      return json({ success: true, data: delivery });
    } catch (error) {
      console.error("[DELIVERY_GET_ID]", error);
      return json({ success: false, message: "Failed to fetch delivery" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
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
      if (body.status && body.status !== existingDelivery.status) {
        await transitionDeliveryStatus({
          deliveryId,
          nextStatus: body.status as DeliveryStatus,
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
        if (body.riderId) {
          const rider = await prisma.user.findUnique({
            where: { id: body.riderId },
            select: { name: true },
          });
          updateData.riderName = rider?.name || null;
        } else {
          updateData.riderName = null;
        }
      }
      if (body.vehicleId !== undefined) updateData.vehicleId = body.vehicleId || null;
      if (body.routeId !== undefined) updateData.routeId = body.routeId || null;
      if (body.pickupAddress !== undefined) updateData.pickupAddress = body.pickupAddress;
      if (body.deliveryAddress !== undefined) updateData.deliveryAddress = body.deliveryAddress;
      if (body.packageDescription !== undefined) updateData.packageDescription = body.packageDescription;
      if (body.packageValue !== undefined) updateData.packageValue = Number(body.packageValue);
      if (body.deliveryFee !== undefined) updateData.deliveryFee = Number(body.deliveryFee);
      if (body.weightKg !== undefined) updateData.weightKg = Number(body.weightKg);
      if (body.scheduledFor !== undefined)
        updateData.scheduledFor = body.scheduledFor ? new Date(body.scheduledFor) : null;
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

      return json({
        success: true,
        message: "Delivery updated successfully",
        data: updated,
      });
    } catch (error) {
      console.error("[DELIVERY_PATCH_ID]", error);
      return json({ success: false, message: "Failed to update delivery" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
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

      return json({ success: true, message: "Delivery deleted successfully" });
    } catch (error) {
      console.error("[DELIVERY_DELETE_ID]", error);
      return json({ success: false, message: "Failed to delete delivery" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
