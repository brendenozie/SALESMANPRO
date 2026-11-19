import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { deductRecipeInventoryForOrder } from "@/lib/pos/restaurantInventoryService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

function deriveOrderKitchenStatus(itemStatuses: string[]): string {
  if (itemStatuses.length === 0) return "SENT";
  const normalized = itemStatuses.map((s) => (s || "PENDING").toUpperCase());
  if (normalized.every((s) => s === "SERVED")) return "SERVED";
  if (normalized.every((s) => s === "READY" || s === "SERVED")) return "READY";
  if (normalized.some((s) => s === "PREPARING" || s === "READY" || s === "SERVED")) {
    return "PREPARING";
  }
  return "SENT";
}

/**
 * GET /api/pos/kds
 * Returns live tickets for the Kitchen Display System (KDS).
 */
async function handleGetKds(req: NextRequest, context: HandlerContext) {
  const { searchParams } = new URL(req.url);
  const companyId = context.companyId;
  const station = searchParams.get("station") || "ALL"; // ALL, KITCHEN, BAR, EXPO
  const showCompleted = searchParams.get("showCompleted") === "true";

  if (!companyId) {
    return NextResponse.json(
      { success: false, error: "Authorized companyId is required" },
      { status: 403 }
    );
  }

  const statusFilter = showCompleted
    ? { in: ["SENT", "PREPARING", "READY", "SERVED"] }
    : { in: ["SENT", "PREPARING", "READY"] };

  const orders = await prisma.customerOrder.findMany({
    where: {
      companyId,
      kitchenStatus: statusFilter,
      status: { notIn: ["CANCELLED", "FAILED"] },
    },
    include: {
      items: {
        include: {
          marketplaceListing: {
            select: {
              id: true,
              name: true,
              productCategory: { select: { name: true } },
              subCategoryName: true,
              tags: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
    take: 60,
  });

  const now = Date.now();

  const tickets = orders.map((ord) => {
    const createdTime = ord.kitchenSentAt
      ? new Date(ord.kitchenSentAt).getTime()
      : new Date(ord.createdAt).getTime();
    const elapsedMinutes = Math.max(0, Math.floor((now - createdTime) / 60000));

    const urgency: "normal" | "warning" | "critical" =
      elapsedMinutes >= 15 ? "critical" : elapsedMinutes >= 8 ? "warning" : "normal";

    const filteredItems = ord.items.map((item) => {
      const catName =
        item.marketplaceListing?.productCategory?.name?.toLowerCase() ||
        item.marketplaceListing?.subCategoryName?.toLowerCase() ||
        "";
      const isBar =
        catName.includes("bar") ||
        catName.includes("drink") ||
        catName.includes("beverage") ||
        catName.includes("cocktail") ||
        catName.includes("beer") ||
        catName.includes("wine") ||
        catName.includes("juice");

      return {
        id: item.id,
        name: item.marketplaceListing?.name || "Kitchen Item",
        quantity: item.quantity,
        course: item.course || "Mains",
        kitchenStatus: item.kitchenStatus || "PENDING",
        notes: item.serviceNotes || undefined,
        options: item.selectedOptions as any,
        station: isBar ? "BAR" : "KITCHEN",
      };
    });

    return {
      id: ord.id,
      orderNumber: ord.trackingNumber || ord.id.slice(-6).toUpperCase(),
      tableNumber: ord.tableNumber || (ord.serviceMode === "DELIVERY" ? "Delivery" : ord.serviceMode === "TAKEAWAY" ? "Takeaway" : "Counter"),
      guestCount: ord.guestCount || 1,
      serviceMode: ord.serviceMode || "DINE_IN",
      cashierName: ord.cashierName || "Staff",
      kitchenStatus: ord.kitchenStatus || "SENT",
      createdAt: ord.createdAt.toISOString(),
      kitchenSentAt: ord.kitchenSentAt ? ord.kitchenSentAt.toISOString() : ord.createdAt.toISOString(),
      elapsedMinutes,
      urgency,
      items: filteredItems,
    };
  });

  const filteredTickets =
    station === "ALL" || station === "EXPO"
      ? tickets
      : tickets.filter((t) => t.items.some((i) => i.station === station));

  return NextResponse.json({
    success: true,
    station,
    ticketsCount: filteredTickets.length,
    tickets: filteredTickets,
  });
}

/**
 * PATCH /api/pos/kds
 * Updates kitchen ticket or item status (e.g. SENT -> PREPARING -> READY -> SERVED).
 */
async function handlePatchKds(req: NextRequest, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return NextResponse.json(
      { success: false, error: "Authorized companyId is required" },
      { status: 403 }
    );
  }

  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { orderId, itemId, status } = body;

  if (!orderId || !status) {
    return NextResponse.json(
      { success: false, error: "orderId and status are required" },
      { status: 400 }
    );
  }

  const validStatuses = ["SENT", "PREPARING", "READY", "SERVED", "BUMPED"];
  if (!validStatuses.includes(status)) {
    return NextResponse.json(
      { success: false, error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` },
      { status: 400 }
    );
  }

  const existingOrder = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    select: { id: true, readyForPickupAt: true },
  });

  if (!existingOrder) {
    return NextResponse.json(
      { success: false, error: "Order not found for this restaurant" },
      { status: 404 }
    );
  }

  const normalizedStatus = status === "BUMPED" ? "SERVED" : status;

  if (itemId) {
    const existingItem = await prisma.orderItem.findFirst({
      where: { id: itemId, orderId },
      select: { id: true },
    });
    if (!existingItem) {
      return NextResponse.json(
        { success: false, error: "Order item not found on this ticket" },
        { status: 404 }
      );
    }

    await prisma.orderItem.update({
      where: { id: itemId },
      data: { kitchenStatus: normalizedStatus },
    });

    const siblingItems = await prisma.orderItem.findMany({
      where: { orderId },
      select: { kitchenStatus: true },
    });
    const derivedOrderStatus = deriveOrderKitchenStatus(
      siblingItems.map((i) => i.kitchenStatus || "PENDING")
    );

    await prisma.customerOrder.update({
      where: { id: orderId },
      data: {
        kitchenStatus: derivedOrderStatus,
        ...(derivedOrderStatus === "READY" && !existingOrder.readyForPickupAt
          ? { readyForPickupAt: new Date() }
          : {}),
      },
    });
  } else {
    await prisma.$transaction([
      prisma.customerOrder.update({
        where: { id: orderId },
        data: {
          kitchenStatus: normalizedStatus,
          ...(normalizedStatus === "READY" && !existingOrder.readyForPickupAt
            ? { readyForPickupAt: new Date() }
            : {}),
        },
      }),
      prisma.orderItem.updateMany({
        where: { orderId },
        data: { kitchenStatus: normalizedStatus },
      }),
    ]);
  }

  if (normalizedStatus === "PREPARING" || normalizedStatus === "READY" || normalizedStatus === "SERVED") {
    deductRecipeInventoryForOrder(companyId, orderId, context.user?.name).catch((err) =>
      console.error("[KDS_RECIPE_DEDUCTION_WARN]", err)
    );
  }

  return NextResponse.json({
    success: true,
    message: `Status updated to ${normalizedStatus}`,
    orderId,
    itemId,
    status: normalizedStatus,
  });
}

/**
 * POST /api/pos/kds
 * Fires a new kitchen order ticket from the POS or Table session.
 */
async function handlePostKds(req: NextRequest, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return NextResponse.json(
      { success: false, error: "Authorized companyId is required" },
      { status: 403 }
    );
  }

  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { tableNumber, items, cashierName, notes } = body;

  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json(
      { success: false, error: "items are required to fire order" },
      { status: 400 }
    );
  }

  const orderNumber = `KOT-${Math.floor(100000 + Math.random() * 900000)}`;
  const totalAmount = items.reduce(
    (sum: number, it: any) => sum + Number(it.price || it.finalPrice || 0) * (it.quantity || 1),
    0
  );

  const newOrder = await prisma.customerOrder.create({
    data: {
      companyId,
      trackingNumber: orderNumber,
      totalPrice: totalAmount,
      totalFinalPrice: totalAmount,
      orderSource: "IN_PERSON",
      status: "PENDING",
      kitchenStatus: "SENT",
      kitchenSentAt: new Date(),
      tableNumber: tableNumber ? String(tableNumber) : undefined,
      cashierName: cashierName || context.user?.name || "Staff",
      serviceMode: "DINE_IN",
      name: tableNumber ? `Table ${tableNumber}` : cashierName ? `${cashierName}'s Order` : "Walk-in Guest",
      notes: notes || undefined,
      items: {
        create: items.map((it: any) => {
          const rawListingId = it.marketplaceListingId || it.id || it.productId;
          const validListingId =
            typeof rawListingId === "string" && /^[0-9a-fA-F]{24}$/.test(rawListingId)
              ? rawListingId
              : undefined;

          const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
          const unitPrice = Number(it.price || it.finalPrice || 0);

          return {
            marketplaceListingId: validListingId,
            quantity: qty,
            price: unitPrice,
            totalPrice: unitPrice * qty,
            course: it.course || "Mains",
            serviceNotes: it.notes || it.serviceNotes || undefined,
            status: "PENDING",
            kitchenStatus: "PREPARING",
            selectedOptions: it.selectedOptions || (it.notes ? [{ category: "Note", name: it.notes }] : undefined),
          };
        }),
      },
    },
    include: {
      items: {
        include: {
          marketplaceListing: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  if (tableNumber) {
    await prisma.restaurantTable
      .updateMany({
        where: { companyId, tableNumber: String(tableNumber) },
        data: {
          status: "OCCUPIED" as any,
          currentOrderId: newOrder.id,
        },
      })
      .catch(() => null);
  }

  return NextResponse.json({
    success: true,
    message: `Order #${orderNumber} fired to kitchen successfully`,
    order: {
      id: newOrder.id,
      orderNumber,
      trackingNumber: orderNumber,
      tableNumber,
      kitchenStatus: "SENT",
      kitchenSentAt: newOrder.kitchenSentAt,
      itemsCount: items.length,
    },
  });
}

export const GET = withApiHandler(handleGetKds, { requireAuth: true, requireTenant: true });
export const PATCH = withApiHandler(handlePatchKds, { requireAuth: true, requireTenant: true });
export const POST = withApiHandler(handlePostKds, { requireAuth: true, requireTenant: true });
