import type { Prisma } from "@prisma/client";
import { ordersOf, type OrderViewer } from "@/lib/orders/orderViewer";

/** Prisma filter for the shipments a signed-in person booked. Always add the company. */
export const shipmentsOf = (viewer: OrderViewer): Prisma.DeliveryWhereInput => ({
  OR: [
    { consumerId: { in: viewer.consumerIds } },
    ...(viewer.email ? [{ customerEmail: { equals: viewer.email, mode: "insensitive" as const } }] : []),
    { CustomerOrders: { some: ordersOf(viewer) } },
  ],
});
