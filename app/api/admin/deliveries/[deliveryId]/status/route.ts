import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { DeliveryStatus } from "@prisma/client";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// POST or PATCH /api/admin/deliveries/[deliveryId]/status
export async function POST(
  req: NextRequest,
  { params }: { params: { deliveryId: string } }
) {
  try {
    const session = await getAuthSession();
    if (!session?.user) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const { deliveryId } = params;
    const body = await req.json();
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
    } = body;

    if (!status) {
      return json({ success: false, message: "Status is required" }, 400);
    }

    const existing = await prisma.delivery.findUnique({
      where: { id: deliveryId },
      select: { id: true, companyId: true },
    });
    if (!existing) {
      return json({ success: false, message: "Delivery not found" }, 404);
    }

    const scope = await resolveAuthorizedCompany(session.user, existing.companyId);
    if (!scope.authorized) {
      return json({ success: false, message: scope.error || "Forbidden" }, scope.status);
    }

    const updated = await transitionDeliveryStatus({
      deliveryId,
      nextStatus: status as DeliveryStatus,
      actorId: session.user.id,
      actorName: session.user.name || "Staff",
      note,
      lat: lat ? Number(lat) : undefined,
      lng: lng ? Number(lng) : undefined,
      locationName,
      failureReason,
      signatureUrl,
      imageUrl,
      recipientName,
      recipientPhone,
    });

    // If advanced to transit/dispatched status, trigger customer notification
    const dispatchedStatuses = ["IN_TRANSIT", "INPROGRESS", "PICKED_UP", "OUT_FOR_DELIVERY", "DRIVER_ASSIGNED", "ASSIGNED"];
    if (dispatchedStatuses.includes(String(status).toUpperCase())) {
      try {
        sendCustomerDispatchNotification({
          deliveryId,
          trackingNumber: updated?.trackingNumber || "",
        }).catch((notifErr) => console.warn("[STATUS_DISPATCH_NOTIF_ASYNC_WARN]", notifErr.message));
      } catch (e: any) {
        console.warn("[STATUS_DISPATCH_NOTIF_WARN]", e.message);
      }
    }

    return json({
      success: true,
      message: `Status updated to ${status}`,
      data: updated,
    });
  } catch (error: any) {
    console.error("[DELIVERY_STATUS_TRANSITION_ERROR]", error);
    return json({ success: false, message: error.message || "Failed to update status" }, 500);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: { deliveryId: string } }
) {
  return POST(req, context);
}
