// File: /app/api/admin/deliveries/orders/route.ts

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isUnset } from "@/lib/isUnset";
import { visibleDeliveries } from "@/lib/logistics/staffAccess";

// ======================================================
// GET /api/admin/deliveries/orders
// Fetch unassigned / dispatchable orders for delivery creation
// ======================================================

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json(
          { success: false, message: "companyId required" },
          { status: 400 }
        );
      }

      // Drivers see their own deliveries, not the orders of every customer.
      if (Object.keys(visibleDeliveries(context)).length > 0) {
        return NextResponse.json({ success: true, data: { items: [], total: 0 } });
      }

      const { searchParams } = new URL(req.url);
      const status = searchParams.get("status"); // optional
      const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 200) || 200));

      const where: any = {
        companyId,
        AND: isUnset("deletedAt"),
        status: status || "COMPLETED",
        OR: [{ deliveryId: { isSet: false } }, { deliveryId: null }, { deliveryId: undefined }],
      };

      const orders = await prisma.customerOrder.findMany({
        where,
        take: limit,
        orderBy: {
          createdAt: "desc",
        },
        include: {
          items: {
            include: {
              marketplaceListing: {
                select: {
                  id: true,
                  name: true,
                  locationName: true,
                },
              },
              product: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      });

      const mapped = orders.flatMap((order) => {
        const shipping: any = order.shippingAddress || {};

        return order.items.map((item) => ({
          id: item.id,
          orderId: order.id,
          customerName: order.name || "Customer",
          customerPhone: order.phone || "",
          customerEmail: order.email || "",
          productName:
            item.marketplaceListing?.name || item.product?.name || "Order Item",
          quantity: item.quantity || 1,
          price: item.price || 0,
          totalFinalPrice: (item.price || 0) * (item.quantity || 1),
          deliveryAddress: shipping.display_name || "No delivery address",
          deliveryLat: shipping.lat || null,
          deliveryLng: shipping.lng || null,
          pickupAddress: item.marketplaceListing?.locationName || "Main Store",
          marketplaceListing: item.marketplaceListing,
          orderCreatedAt: order.createdAt,
          paymentStatus: order.paymentStatus,
          orderStatus: order.status,
        }));
      });

      return NextResponse.json({
        success: true,
        count: mapped.length,
        data: {
          items: mapped,
        },
      });
    } catch (error) {
      console.error("DELIVERY ORDERS API ERROR:", error);
      return NextResponse.json(
        {
          success: false,
          message: "Failed to fetch delivery orders",
        },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage"], companyRecords: { deliveryId: "delivery", orderId: "customerOrder" } }
);
