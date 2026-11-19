import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { isValidTransition, transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
const NON_RESCHEDULABLE = new Set([
  "PICKED_UP",
  "ORDER_COLLECTED",
  "IN_TRANSIT",
  "INPROGRESS",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
  "RETURNED",
]);

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string; deliveryId: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug, deliveryId } = await params;
    if (!isValidObjectId(deliveryId)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { action, scheduledFor, reason } = body;

    const company = await prisma.company.findFirst({
      where: { OR: [{ slug }, { domain: slug }] },
      select: { id: true },
    });

    if (!company) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const userId = session.user.id;
    const userEmail = session.user.email;

    const consumer = await prisma.consumer.findFirst({
      where: {
        companyId: company.id,
        OR: [{ userId }, ...(userEmail ? [{ email: userEmail }] : [])],
      },
      select: { id: true },
    });

    // Strict customer ownership check scoped to companyId
    const delivery = await prisma.delivery.findFirst({
      where: {
        id: deliveryId,
        companyId: company.id,
        OR: [
          ...(consumer ? [{ consumerId: consumer.id }] : []),
          ...(userEmail ? [{ customerEmail: userEmail }] : []),
          {
            CustomerOrders: {
              some: {
                OR: [
                  { userId },
                  ...(consumer ? [{ consumerId: consumer.id }] : []),
                  ...(userEmail ? [{ email: userEmail }] : []),
                ],
              },
            },
          },
        ],
      },
    });

    if (!delivery) {
      return NextResponse.json({ error: "Delivery not found or access denied" }, { status: 404 });
    }

    if (action === "RESCHEDULE") {
      if (!scheduledFor) {
        return NextResponse.json({ error: "New scheduledFor date is required" }, { status: 400 });
      }
      if (NON_RESCHEDULABLE.has(delivery.status)) {
        return NextResponse.json(
          { error: `Cannot reschedule a delivery in ${delivery.status} status` },
          { status: 400 }
        );
      }
      const nextDate = new Date(scheduledFor);
      if (isNaN(nextDate.getTime())) {
        return NextResponse.json({ error: "Invalid scheduledFor date" }, { status: 400 });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const d = await tx.delivery.update({
          where: { id: delivery.id },
          data: { scheduledFor: nextDate },
        });
        await tx.deliveryTracking.create({
          data: {
            deliveryId: delivery.id,
            lat: 0,
            lng: 0,
            status: delivery.status,
            locationName: delivery.pickupAddress || "Customer Portal",
            note: `Customer rescheduled pickup/delivery to ${nextDate.toLocaleString()}`,
          },
        });
        return d;
      });

      sendCustomerDispatchNotification({
        deliveryId: delivery.id,
        trackingNumber: delivery.trackingNumber,
      }).catch(() => {});

      return NextResponse.json({
        success: true,
        message: "Delivery rescheduled successfully",
        delivery: updated,
      });
    }

    if (action === "CANCEL") {
      if (!isValidTransition(delivery.status, "CANCELLED")) {
        return NextResponse.json(
          { error: `Cannot cancel a delivery in ${delivery.status} status` },
          { status: 400 }
        );
      }

      const updated = await transitionDeliveryStatus({
        deliveryId: delivery.id,
        nextStatus: "CANCELLED",
        actorId: userId,
        actorName: session.user.name || "Customer",
        note: reason ? `Cancelled by customer: ${reason}` : "Cancelled by customer",
      });

      return NextResponse.json({
        success: true,
        message: "Booking cancelled successfully",
        delivery: updated,
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error: any) {
    console.error("[CUSTOMER_LOGISTICS_ACTION_ERROR]", error);
    return NextResponse.json(
      { error: "Failed to update booking" },
      { status: 500 }
    );
  }
}
