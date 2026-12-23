import { visibleDeliveries } from "@/lib/logistics/staffAccess";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// POST /api/admin/deliveries/[deliveryId]/notify-customer
export const POST = withApiHandler(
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
          company: { select: { name: true, contactPhone: true } },
          proofs: { where: { otpCode: { not: null } }, select: { otpCode: true }, take: 1 },
          rider: { select: { name: true, phone: true } },
          vehicle: { select: { registration: true, model: true } },
        },
      });

      if (!delivery) {
        return json({ success: false, message: "Delivery not found" }, 404);
      }

      const res = await sendCustomerDispatchNotification({
        deliveryId,
        trackingNumber: delivery.trackingNumber,
        customerPhone: delivery.customerContact,
        customerName: delivery.customerName,
        storeName: delivery.company?.name,
        riderName: delivery.rider?.name,
        riderPhone: delivery.rider?.phone,
        riderVehicle: delivery.vehicle
          ? `${delivery.vehicle.model || ""} (${delivery.vehicle.registration || ""})`.trim()
          : undefined,
        dropoffAddress: delivery.deliveryAddress || null,
        handoverOtp: delivery.proofs?.[0]?.otpCode,
      });

      return json({
        success: true,
        message: `Notification sent to ${delivery.customerContact || "recipient"} via SMS & WhatsApp`,
        result: res,
      });
    } catch (error) {
      console.error("[NOTIFY_CUSTOMER_API_ERROR]", error);
      return json({ success: false, message: "Failed to notify customer" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "orders.process"], companyRecords: { deliveryId: "delivery" } }
);
