import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import { mergeBills } from "@/lib/pos/restaurantService";
import { actorOf, restaurantApi } from "@/lib/restaurant/api";
import {
  ASSIGN_PERMISSIONS, PAYMENT_PERMISSIONS, assignRider, getRestaurantOrder, listRestaurantOrders, listRestaurantRiders, performOrderAction, takePayment,
} from "@/lib/restaurant/orderService";
import { OrderRefusedError } from "@/lib/restaurant/orderPolicies";
import type { PermissionId } from "@/lib/rbac/permissions";

export const dynamic = "force-dynamic";
const VIEW: PermissionId[] = ["orders.view", "orders.process", "logistics.view", "restaurant.manage"];

/** The live board. `?view=closed` for the last day, `?orderId=` for one order, `?riders=true` to include who can deliver. */
export const GET = restaurantApi(VIEW, async (req, context) => {
  const q = new URL(req.url).searchParams;
  const staff = context.authContext as any;
  const orderId = q.get("orderId");
  if (orderId) {
    if (!/^[0-9a-f]{24}$/i.test(orderId)) return formatResponse(false, null, "Order not found.", 404);
    return formatResponse(true, (await getRestaurantOrder(context.companyId!, orderId, staff)).card, "Order", 200);
  }
  const orders = await listRestaurantOrders(context.companyId!, staff, q.get("view") === "closed" ? "closed" : "open");
  const mayAssign = staff.isSuperAdmin || staff.isCompanyOwner || ASSIGN_PERMISSIONS.some((p) => staff.permissions.includes(p));
  const riders = q.get("riders") === "true" && mayAssign ? await listRestaurantRiders(context.companyId!) : undefined;
  return formatResponse(true, { orders, riders }, "Orders", 200);
});

const actionSchema = z.object({
  companyId: z.string().optional(),
  orderId: objectIdSchema,
  action: z.enum(["ACCEPT", "REJECT", "START", "READY", "DISPATCH", "COMPLETE", "FAIL_DELIVERY", "CANCEL", "ASSIGN_RIDER", "TAKE_PAYMENT"]),
  reason: z.string().trim().max(300).optional(),
  prepMinutes: z.coerce.number().int().min(1).max(600).optional(),
  riderId: objectIdSchema.optional(),
  cashReceived: z.boolean().optional(),
  handoverCode: z.string().trim().max(10).optional(),
  recipientName: z.string().trim().max(120).optional(),
  method: z.enum(["cash", "card", "mpesa"]).optional(),
  posMpesa: z.unknown().optional(),
  /** Later rounds of the same table's bill, joined into `orderId` before it is paid. */
  withOrderIds: z.array(objectIdSchema).max(20).optional(),
});

export const PATCH = restaurantApi([...VIEW, "pos.create_sale", "orders.cancel"], async (req, context) => {
  const parsed = await parseJsonBody(req, actionSchema);
  if (!parsed.success) return parsed.response;
  const { orderId, action, ...body } = parsed.data;
  const companyId = context.companyId!;
  const staff = context.authContext as any;
  const actor = actorOf(context);
  const can = (perms: string[]) => staff.isSuperAdmin || staff.isCompanyOwner || perms.some((p) => staff.permissions.includes(p));

  if (action === "ASSIGN_RIDER") {
    if (!can(ASSIGN_PERMISSIONS)) return formatResponse(false, null, "You do not have permission to do that.", 403);
    if (!body.riderId) return formatResponse(false, null, "Choose a rider.", 400);
    await assignRider(companyId, orderId, body.riderId, actor);
  } else if (action === "TAKE_PAYMENT") {
    if (!can(PAYMENT_PERMISSIONS)) return formatResponse(false, null, "You do not have permission to do that.", 403);
    for (const sourceOrderId of new Set(body.withOrderIds || [])) {
      if (sourceOrderId === orderId) throw new OrderRefusedError("An order cannot be joined to itself.", 400);
      await mergeBills({ companyId, sourceOrderId, targetOrderId: orderId, staffId: actor.id!, staffName: actor.name, reason: "One bill for the table" });
    }
    await takePayment({ companyId, orderId, method: body.method || "cash", posMpesa: body.posMpesa, actor, user: context.user });
  } else {
    await performOrderAction({ companyId, orderId, action, staff, actor, user: context.user, ...body });
  }
  return formatResponse(true, (await getRestaurantOrder(companyId, orderId, staff)).card, "Order updated", 200);
});
