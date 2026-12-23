import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { createOrder } from "@/lib/orders/centralizedCreateOrder";
import { PricingError } from "@/lib/pricing";
import { actorOf, restaurantApi } from "@/lib/restaurant/api";
import { awaitsPayment, getOrderStage, isDeliveryOrder, isPaid, transitionRestaurantOrder, type OrderAction } from "@/lib/restaurant/orderLifecycle";
import { OrderRefusedError } from "@/lib/restaurant/orderPolicies";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

function deriveOrderKitchenStatus(itemStatuses: string[]): string {
  if (itemStatuses.length === 0) return "SENT";
  const normalized = itemStatuses.map((s) => ((s || "PENDING").toUpperCase() === "COOKING" ? "PREPARING" : (s || "PENDING").toUpperCase()));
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
      status: { notIn: ["CANCELLED", "FAILED", "REFUNDED"] },
      // Tickets nobody bumped yesterday must not push today's off the screen.
      kitchenSentAt: { gte: new Date(Date.now() - (showCompleted ? 6 : 24) * 60 * 60_000) },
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
    orderBy: { kitchenSentAt: showCompleted ? "desc" : "asc" },
    take: 100,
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
        kitchenStatus: STATUS[(item.kitchenStatus || "PENDING").toUpperCase()] || "SENT",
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
      notes: ord.notes || undefined,
      accepted: ord.storeConfirmationStatus === "ACCEPTED" || Boolean(ord.tableId),
      channel: ord.channel,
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
      : tickets
          .map((t) => ({ ...t, items: t.items.filter((i) => i.station === station) }))
          .filter((t) => t.items.length > 0);

  return NextResponse.json({
    success: true,
    station,
    ticketsCount: filteredTickets.length,
    tickets: filteredTickets,
  });
}

/** What screens call each step, old names included. */
const STATUS: Record<string, "SENT" | "PREPARING" | "READY" | "SERVED"> = {
  PENDING: "SENT", SENT: "SENT", COOKING: "PREPARING", PREPARING: "PREPARING", READY: "READY", SERVED: "SERVED", BUMPED: "SERVED",
};

/**
 * PATCH /api/pos/kds
 * Moves a ticket, or one dish on it. The order follows its dishes, through the shared order lifecycle.
 */
async function handlePatchKds(req: NextRequest, context: HandlerContext) {
  const companyId = context.companyId!;
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const { orderId, itemId, status } = parsedBody.data as any;
  const next = STATUS[String(status || "").toUpperCase()];
  if (!orderId || !next) {
    return NextResponse.json({ success: false, error: "orderId and a valid status are required" }, { status: 400 });
  }
  const order: any = /^[0-9a-f]{24}$/i.test(String(orderId))
    ? await prisma.customerOrder.findFirst({ where: { id: orderId, companyId }, include: { items: { select: { id: true, kitchenStatus: true } } } })
    : null;
  if (!order) return NextResponse.json({ success: false, error: "Order not found for this restaurant" }, { status: 404 });
  if (itemId && !order.items.some((i: any) => i.id === itemId)) {
    return NextResponse.json({ success: false, error: "Order item not found on this ticket" }, { status: 404 });
  }
  if (awaitsPayment(order)) return NextResponse.json({ success: false, error: "The customer has not paid yet." }, { status: 409 });
  if (["CANCELLED", "COMPLETED", "REFUNDED", "OUT_FOR_DELIVERY"].includes(order.status)) {
    return NextResponse.json({ success: false, error: "This order is already closed." }, { status: 409 });
  }

  let target = next;
  if (itemId) {
    await prisma.orderItem.update({ where: { id: itemId }, data: { kitchenStatus: next } });
    target = deriveOrderKitchenStatus(order.items.map((i: any) => (i.id === itemId ? next : i.kitchenStatus))) as typeof next;
  }
  const actor = actorOf(context);
  const stage = getOrderStage(order);
  const move = (action: OrderAction) => transitionRestaurantOrder({ companyId, orderId, action, actor });

  try {
    if (target === "PREPARING" && stage !== "PREPARING") {
      await move("START");
      // Starting one dish does not start the others.
      if (itemId) await restoreItems(order.items, itemId, next);
    }
    if (target === "READY" && stage !== "READY") await move("READY");
    if (target === "SERVED") {
      if (stage !== "READY") await move("READY");
      // A paid order is finished once served. An unpaid one waits for the cashier, and a delivery for its rider.
      if (isPaid(order) && !isDeliveryOrder(order)) await move("COMPLETE");
      else {
        await prisma.customerOrder.update({ where: { id: orderId }, data: { kitchenStatus: "SERVED" } });
        await prisma.orderItem.updateMany({ where: { orderId }, data: { kitchenStatus: "SERVED" } });
      }
    }
  } catch (e: any) {
    if (e instanceof OrderRefusedError) return NextResponse.json({ success: false, error: e.message }, { status: e.status });
    throw e;
  }
  return NextResponse.json({ success: true, message: `Status updated to ${next}`, orderId, itemId, status: next, orderStatus: target });
}

async function restoreItems(items: any[], changedId: string, next: string) {
  await Promise.all(items.map((i) => prisma.orderItem.update({ where: { id: i.id }, data: { kitchenStatus: i.id === changedId ? next : i.kitchenStatus } })));
}

/**
 * POST /api/pos/kds
 * Fires a ticket from the register. Prices, stock and the table all go through createOrder, and the order is
 * unpaid until the register takes payment for it.
 */
async function handlePostKds(req: NextRequest, context: HandlerContext) {
  const companyId = context.companyId!;
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const { tableNumber, items, cashierName, notes, idempotencyKey } = parsedBody.data as any;
  const idOf = (it: any) => it.marketplaceListingId || it.id || it.productId;
  if (!Array.isArray(items) || items.length === 0 || items.some((it) => !idOf(it))) {
    return NextResponse.json({ success: false, error: "items are required to fire order" }, { status: 400 });
  }
  const table = tableNumber
    ? await prisma.restaurantTable.findFirst({ where: { companyId, tableNumber: String(tableNumber), isActive: true }, select: { id: true, tableNumber: true, currentSessionId: true } })
    : null;
  if (tableNumber && !table) return NextResponse.json({ success: false, error: `Table ${tableNumber} was not found.` }, { status: 404 });

  try {
    const { order } = await createOrder({
      companyId,
      name: table ? `Table ${table.tableNumber}` : "Walk-in Guest",
      email: "", phone: "",
      paymentOption: "pending",
      orderSource: "IN_PERSON",
      channel: "POS",
      actorType: "STAFF",
      isWalkIn: true,
      items: items.map((it: any) => ({
        marketplaceListingId: String(idOf(it)),
        quantity: Math.max(1, parseInt(it.quantity, 10) || 1),
        course: it.course || "Mains",
        serviceNotes: it.serviceNotes || it.notes || null,
        selectedOptions: Array.isArray(it.selectedOptions) ? it.selectedOptions.filter((o: any) => o?.category && o?.name) : [],
      })),
      tableId: table?.id, tableNumber: table?.tableNumber, tableSessionId: table?.currentSessionId || undefined,
      serviceMode: table ? "DINE_IN" : "TAKEAWAY",
      kitchenStatus: "SENT",
      cashierName: cashierName || context.user?.name || "Staff",
      operatorId: context.user?.id,
      notes: notes || undefined,
      idempotencyKey: idempotencyKey || undefined,
    });
    return NextResponse.json({
      success: true,
      message: `Order #${order.trackingNumber} fired to kitchen successfully`,
      order: {
        id: order.id, orderNumber: order.trackingNumber, trackingNumber: order.trackingNumber, tableNumber: order.tableNumber,
        total: order.totalFinalPrice, kitchenStatus: "SENT", kitchenSentAt: order.kitchenSentAt, itemsCount: items.length,
      },
    });
  } catch (e: any) {
    if (e instanceof PricingError || /^Insufficient stock|no longer available/i.test(String(e?.message))) {
      return NextResponse.json({ success: false, error: e.message }, { status: (e as any).status || 409 });
    }
    throw e;
  }
}

export const GET = restaurantApi(["restaurant.view", "restaurant.manage", "orders.process", "pos.access"], handleGetKds, { requireAuth: true, requireTenant: true });
export const PATCH = restaurantApi(["restaurant.manage", "orders.process", "pos.access"], handlePatchKds, { requireAuth: true, requireTenant: true });
export const POST = restaurantApi(["pos.create_sale", "orders.create"], handlePostKds, { requireAuth: true, requireTenant: true });
