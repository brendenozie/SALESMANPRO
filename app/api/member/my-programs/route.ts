import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/** The signed-in person's own purchases. Ids in the address are ignored. */
export const GET = withApiHandler(async (_req, context) => {
  try {
    const userId = context.user!.id;
    const consumers = await prisma.consumer.findMany({ where: { userId }, take: 50, select: { id: true } });

    // Orders hold either the customer record or the account itself.
    const paidOrders = await prisma.customerOrder.findMany({
      take: 100,
      where: { consumerId: { in: [userId, ...consumers.map((c) => c.id)] } },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });

    // One row per item, so the page can list them directly
    const purchasedPrograms = paidOrders.flatMap((order) =>
      order.items.map((item) => ({
        id: item.id,
        orderId: order.id,
        trackingNumber: order.trackingNumber,
        marketplaceListingId: item.marketplaceListingId,
        price: item.price,
        quantity: item.quantity,
        scheduledDate: item.date,
        scheduledTimeSlot: item.timeSlot,
        purchasedAt: order.createdAt,
        paymentMethod: order.paymentOption,
      })),
    );

    return NextResponse.json({ success: true, programs: purchasedPrograms });
  } catch (error: any) {
    console.error("Failed to retrieve user programs:", error);
    return NextResponse.json({ success: false, error: "Failed to retrieve user programs" }, { status: 500 });
  }
}, { requireAuth: true });

/** Answers the browser's cross-origin check. */
export const OPTIONS = GET;
