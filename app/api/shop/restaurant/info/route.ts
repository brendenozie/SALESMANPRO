import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getOrderingStatus, isRestaurantCompany, normalizeOrderPolicies, readOpeningHours } from "@/lib/restaurant/orderPolicies";

export const dynamic = "force-dynamic";

/** What customers may know before ordering: whether the restaurant is open, how it serves, and its delivery terms. */
export async function GET(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }
  const slug = new URL(req.url).searchParams.get("slug")?.trim();
  if (!slug) return NextResponse.json({ success: false, error: "slug is required" }, { status: 400 });
  const company = await prisma.company.findFirst({
    where: { slug },
    select: {
      id: true, category: true, variant: true, currency: true, openingHours: true, restaurantOrderPolicies: true, address: true, contactPhone: true,
      ShippingSettings: { select: { standardRate: true, expressRate: true, pickupInstructions: true } },
    },
  });
  if (!company || !isRestaurantCompany(company)) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  const p = normalizeOrderPolicies(company.restaurantOrderPolicies);
  return NextResponse.json({
    success: true,
    data: {
      companyId: company.id,
      currency: company.currency || "KES",
      ...getOrderingStatus(company),
      openingHours: readOpeningHours(company.openingHours),
      deliveryZones: p.deliveryZones,
      payLater: p.payLaterEnabled,
      minDeliveryOrder: p.minDeliveryOrder,
      prepMinutes: p.prepMinutes || null,
      expressDelivery: p.deliveryZones.length === 0 && Number(company.ShippingSettings?.expressRate) > 0,
      pickupInstructions: company.ShippingSettings?.pickupInstructions || null,
      address: company.address, contactPhone: company.contactPhone,
    },
  });
}
