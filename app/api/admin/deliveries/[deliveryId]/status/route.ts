import { mayBypassHandoverPin, visibleDeliveries } from "@/lib/logistics/staffAccess";
import { isShipment } from "@/lib/logistics/shipmentNotifier";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { DeliveryStatus } from "@prisma/client";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { lifecycleErrorStatus } from "@/lib/logistics/tenantGuards";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const statusSchema = z.object({
  status: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.nativeEnum(DeliveryStatus, { errorMap: () => ({ message: "Unknown delivery status" }) })),
  note: z.string().trim().optional(),
  lat: z.union([z.number(), z.string()]).optional().nullable(),
  lng: z.union([z.number(), z.string()]).optional().nullable(),
  locationName: z.string().trim().optional(),
  failureReason: z.string().trim().optional(),
  signatureUrl: z.string().trim().optional(),
  imageUrl: z.string().trim().optional(),
  recipientName: z.string().trim().optional(),
  recipientPhone: z.string().trim().optional(),
});

// POST or PATCH /api/admin/deliveries/[deliveryId]/status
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

      const parsed = await parseJsonBody(req, statusSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const {
        status,
        note,
        lat,
        lng,
        locationName,
        failureReason,
        signatureUrl,
        imageUrl,
        recipientName,
        recipientPhone,
      } = parsed.data;

      const existing = await prisma.delivery.findFirst({
        where: { id: deliveryId, companyId, AND: [visibleDeliveries(context)] },
        select: { id: true, companyId: true, serviceType: true, company: { select: { id: true, category: true, variant: true } } },
      });
      if (!existing) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      const updated = await transitionDeliveryStatus({
        deliveryId,
        nextStatus: status as DeliveryStatus,
        actorId: context.user!.id,
        actorName: context.user?.name || "Staff",
        note,
        lat: Number.isFinite(Number(lat)) && lat !== null && lat !== "" ? Number(lat) : undefined,
        lng: Number.isFinite(Number(lng)) && lng !== null && lng !== "" ? Number(lng) : undefined,
        locationName,
        failureReason,
        signatureUrl,
        imageUrl,
        recipientName,
        recipientPhone,
        requirePin: !mayBypassHandoverPin(context),
        customerNote: status === "CANCELLED" ? note : undefined,
      });

      const dispatchedStatuses = [
        "IN_TRANSIT",
        "INPROGRESS",
        "PICKED_UP",
        "OUT_FOR_DELIVERY",
        "DRIVER_ASSIGNED",
        "ASSIGNED",
      ];
      // A logistics shipment has already told its customer, step by step.
      if (!isShipment(existing, existing.company) && dispatchedStatuses.includes(String(status).toUpperCase())) {
        try {
          sendCustomerDispatchNotification({
            deliveryId,
            trackingNumber: updated?.trackingNumber || "",
          }).catch((notifErr) =>
            console.warn("[STATUS_DISPATCH_NOTIF_ASYNC_WARN]", notifErr?.message)
          );
        } catch (e: any) {
          console.warn("[STATUS_DISPATCH_NOTIF_WARN]", e?.message);
        }
      }

      return json({
        success: true,
        message: `Status updated to ${status}`,
        data: updated,
      });
    } catch (error: any) {
      console.error("[DELIVERY_STATUS_TRANSITION_ERROR]", error);
      // Invalid transitions / missing proof are client errors, not server errors
      const httpStatus = lifecycleErrorStatus(error);
      return json(
        { success: false, message: httpStatus === 500 ? "Failed to update status" : error.message },
        httpStatus
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "orders.process"], companyRecords: { deliveryId: "delivery" } }
);

export const PATCH = POST;
