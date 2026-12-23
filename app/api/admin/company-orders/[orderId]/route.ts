import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import { retryOnConflict } from "@/lib/retryOnConflict";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();
// --------------------
// Types
// --------------------

type RouteParams = {
  adminSlug: string;
  orderId: string;
};

type HandlerContext = {
  /** The company this person is signed in to. */
  companyId?: string;
  params: RouteParams;
  user?: {
    id: string;
    role?: string;
  };
};

const VALID_ORDER_STATUSES = [
  "PENDING",
  "COMPLETED",
  "CANCELLED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "REFUNDED",
] as const;

type OrderStatus = (typeof VALID_ORDER_STATUSES)[number];

// --------------------
// Helpers
// --------------------

async function getCompanyIdBySlug(slug: string): Promise<string | null> {
  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true },
  });
  return company?.id ?? null;
}

// --------------------
// GET Handler
// --------------------

async function handleGet(
  request: Request,
  { params, companyId: ownCompanyId }: HandlerContext
): Promise<NextResponse> {
  const { adminSlug, orderId } = params;
    if (!isValidObjectId(orderId)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }

  const companyId = await getCompanyIdBySlug(adminSlug);
  // The address names a store, but only the signed-in company's orders may be used.
  if (!companyId || companyId !== ownCompanyId) {
    return NextResponse.json({ message: "Company not found" }, { status: 404 });
  }

  const order = await prisma.customerOrder.findUnique({
    where: {
      id: orderId,
      companyId,
    },
    include: {
      items: {
        include: {
          marketplaceListing: {
            select: {
              id: true,
              name: true,
              sellingPrice: true,
            },
          },
        },
      },
      Payment: {
        select: {
          transactionId: true,
          status: true,
        },
        take: 1,
      },
    },
  });

  if (!order) {
    return NextResponse.json({ message: "Order not found" }, { status: 404 });
  }

  const response = {
    id: order.id,
    consumerId: order.consumerId,
    customerName: order.name ?? "N/A",
    customerEmail: order.email ?? "N/A",
    phone: order.phone ?? "N/A",
    totalPrice: order.totalPrice,
    createdAt: order.createdAt,
    status: order.status,
    orderSource: order.orderSource,
    paymentMethod: order.paymentOption ?? "N/A",
    paymentTransactionId: order.Payment[0]?.transactionId ?? null,
    items: order.items.map(item => ({
      orderItemId: item.id,
      ticketProductId: item.marketplaceListingId,
      ticketType: item.marketplaceListing?.name ?? "N/A",
      eventName: "Associated Event Name (future lookup)",
      quantity: item.quantity,
      price: item.price,
    })),
  };

  return NextResponse.json(response, { status: 200 });
}

// --------------------
// PUT Handler
// --------------------

async function handlePut(
  request: Request,
  { params, companyId: ownCompanyId }: HandlerContext
): Promise<NextResponse> {
  const { adminSlug, orderId } = params;
    if (!isValidObjectId(orderId)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
  const parsedBody = await parseJsonBody(request, adminPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { status, notes } = parsedBody.data as any;

  if (!status || !VALID_ORDER_STATUSES.includes(status)) {
    return NextResponse.json(
      { message: "Invalid or missing order status" },
      { status: 400 }
    );
  }

  const companyId = await getCompanyIdBySlug(adminSlug);
  // The address names a store, but only the signed-in company's orders may be used.
  if (!companyId || companyId !== ownCompanyId) {
    return NextResponse.json({ message: "Company not found" }, { status: 404 });
  }

  const updatedOrder = await retryOnConflict(() => prisma.$transaction(async tx => {
    const order = await tx.customerOrder.update({
      where: {
        id: orderId,
        companyId,
      },
      data: {
        status,
      },
    });

    // Handle refunds / cancellations atomically
    if (status === "REFUNDED" || status === "CANCELLED") {
      const orderItems = await tx.orderItem.findMany({
        where: { orderId },
        select: {
          marketplaceListingId: true,
          quantity: true,
        },
      });

      for (const item of orderItems) {
        if (!item.marketplaceListingId) continue;

        await tx.marketplaceListings.update({
          where: { id: item.marketplaceListingId },
          data: {
            quantity: { increment: item.quantity },
          },
        });
      }

      await tx.payment.updateMany({
        where: { orderId },
        data: { status: "REFUNDED" },
      });
    }

    return order;
  }));

  return NextResponse.json(
    {
      message: "Order status updated successfully",
      order: updatedOrder,
    },
    { status: 200 }
  );
}

// --------------------
// Exports
// --------------------

export const GET = withApiHandler(handleGet);
// Scoped to context.companyId
export const PUT = withApiHandler(handlePut);

// import { NextResponse } from "next/server";