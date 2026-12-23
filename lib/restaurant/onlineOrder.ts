/**
 * lib/restaurant/onlineOrder.ts
 *
 * The rules a restaurant sets for orders customers place themselves, checked on the server when the order is made.
 */
import prisma from "../../server/db/prismadb";
import { getOrderingStatus, normalizeOrderPolicies, OrderRefusedError, type ServiceMode } from "./orderPolicies";

const LABEL: Record<ServiceMode, string> = { DELIVERY: "delivery", TAKEAWAY: "takeaway", DINE_IN: "table orders" };

/** Refuses an order the restaurant cannot take. Returns the table number as the restaurant writes it. */
export async function assertOnlineOrderAllowed(input: {
  companyId: string;
  company: { restaurantOrderPolicies?: unknown; openingHours?: unknown };
  serviceMode?: string | null;
  tableNumber?: string | null;
  deliveryZone?: string | null;
  shippingAddress?: any;
  foodTotal: number;
  paymentOption?: string | null;
}): Promise<string | undefined> {
  const status = getOrderingStatus(input.company);
  if (!status.open) throw new OrderRefusedError(status.reason!);
  const policies = normalizeOrderPolicies(input.company.restaurantOrderPolicies);
  // Other checkouts that sell a restaurant's dishes do not say how the order leaves the kitchen.
  const mode = String(input.serviceMode || "").toUpperCase() as ServiceMode;
  if (!mode) return undefined;
  if (!(mode in LABEL)) throw new OrderRefusedError("Choose delivery, takeaway or dine-in.", 400);
  if (!status.modes.includes(mode)) throw new OrderRefusedError(`This restaurant does not offer ${LABEL[mode]} online.`);

  if (!policies.payLaterEnabled && ["cod", "pickupatshop", "pending"].includes(String(input.paymentOption || "cod").toLowerCase())) {
    throw new OrderRefusedError("Please pay online to place this order.", 400);
  }

  if (mode === "DELIVERY") {
    const a = input.shippingAddress;
    const address = typeof a === "string" ? a : a?.display_name || a?.address || a?.formatted || a?.street;
    if (!String(address || "").trim()) throw new OrderRefusedError("Enter a delivery address.", 400);
    if (policies.deliveryZones.length > 0 && !policies.deliveryZones.some((z) => z.name.toLowerCase() === String(input.deliveryZone || "").trim().toLowerCase())) {
      throw new OrderRefusedError(`Choose one of the areas we deliver to: ${policies.deliveryZones.map((z) => z.name).join(", ")}.`, 400);
    }
    if (input.foodTotal < policies.minDeliveryOrder) {
      throw new OrderRefusedError(`The smallest delivery order is KES ${policies.minDeliveryOrder.toLocaleString()}.`, 400);
    }
  }
  if (mode === "DINE_IN") {
    const wanted = String(input.tableNumber || "").trim();
    if (!wanted) throw new OrderRefusedError("Enter your table number.", 400);
    const table = await prisma.restaurantTable.findFirst({
      where: { companyId: input.companyId, isActive: true, tableNumber: { equals: wanted, mode: "insensitive" } },
      select: { tableNumber: true },
    });
    if (!table) throw new OrderRefusedError(`We could not find table "${wanted.slice(0, 20)}". Check the number on your table.`, 400);
    return table.tableNumber;
  }
  return undefined;
}
