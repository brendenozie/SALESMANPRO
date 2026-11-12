import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// POST /api/admin/deliveries/[deliveryId]/notify-customer
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ deliveryId: string }> | { deliveryId: string } }
) {
  try {
    const session = await getAuthSession();
    if (!session?.user) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const { deliveryId } = await Promise.resolve(context.params);
    const body = await req.json().catch(() => ({}));
    const { customMessage } = body;

    const delivery = await prisma.delivery.findUnique({
      where: { id: deliveryId },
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
      riderVehicle: delivery.vehicle ? `${delivery.vehicle.model || ""} (${delivery.vehicle.registration || ""})`.trim() : undefined,
      dropoffAddress: delivery.deliveryAddress || delivery.destination,
      handoverOtp: delivery.proofs?.[0]?.otpCode,
    });

    return json({
      success: true,
      message: `Notification sent to ${delivery.customerContact || "recipient"} via SMS & WhatsApp`,
      result: res,
    });
  } catch (error: any) {
    console.error("[NOTIFY_CUSTOMER_API_ERROR]", error);
    return json({ success: false, message: error.message || "Failed to notify customer" }, 500);
  }
}

