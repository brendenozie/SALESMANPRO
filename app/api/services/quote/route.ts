/**
 * app/api/services/quote/route.ts
 *
 * Public price and booking terms for one service. Uses the same pricing engine as the checkout, so the
 * price a customer sees is the price they are charged.
 */
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { calculateOrderPricing, getServiceAddons, PricingError, serviceListPrice } from "@/lib/pricing";
import { parseDurationStringToMinutes } from "@/lib/services/availabilityEngine";
import { normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { HIDDEN_LISTING_STATUSES } from "@/lib/tenant-product-service";

const isId = (v: string | null): v is string => Boolean(v && /^[0-9a-fA-F]{24}$/.test(v));

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const serviceId = searchParams.get("serviceId");
    if (!isId(companyId) || !isId(serviceId)) {
      return NextResponse.json({ success: false, error: "Unknown service." }, { status: 400 });
    }
    const [listing, company, addons] = await Promise.all([
      prisma.marketplaceListings.findFirst({
        where: { id: serviceId, companyId, status: { notIn: HIDDEN_LISTING_STATUSES } },
        select: { id: true, name: true, duration: true, isAvailable: true, sellingPrice: true, finalPrice: true, startDealDate: true, endDealDate: true, pricingTiers: true, images: true, deliveryMethod: true, requiredClientInfo: true },
      }),
      prisma.company.findUnique({ where: { id: companyId }, select: { currency: true, serviceBookingPolicies: true } }),
      prisma.serviceAddon.findMany({
        where: { companyId, isActive: true, OR: [{ marketplaceListingId: serviceId }, { marketplaceListingId: null }, { marketplaceListingId: { isSet: false } }] },
        select: { id: true, name: true, description: true, price: true, durationMinutes: true },
        orderBy: { name: "asc" },
        take: 30,
      }),
    ]);
    if (!listing || !company) return NextResponse.json({ success: false, error: "This service is no longer offered." }, { status: 404 });

    const tierId = searchParams.get("tierId") || undefined;
    const selectedAddons = (searchParams.get("addons") || "")
      .split(",")
      .filter(Boolean)
      .map((part) => ({ addonId: part.split(":")[0], quantity: Number(part.split(":")[1]) || 1 }));
    const promoCode = searchParams.get("promoCode")?.trim() || undefined;
    try {
      const [price, extras] = await Promise.all([
        calculateOrderPricing({
          companyId,
          isServiceOrder: true,
          promoCode,
          // The placeholder date marks this as an appointment for services saved without a type.
          items: [{ marketplaceListingId: serviceId, quantity: 1, date: "quote", tierId, selectedAddons }],
        }),
        getServiceAddons(companyId, serviceId, selectedAddons),
      ]);
      const base = parseDurationStringToMinutes(listing.duration) || 30;
      const policies = normalizeBookingPolicies(company.serviceBookingPolicies);
      return NextResponse.json({
        success: true,
        data: {
          serviceId,
          name: listing.name,
          image: ((listing.images as any[]) || []).map((i) => (typeof i === "string" ? i : i?.url)).find(Boolean) || null,
          isAvailable: listing.isAvailable,
          currency: company.currency || "KES",
          price: serviceListPrice(listing),
          subtotal: price.subtotal,
          discount: price.totalDiscount,
          tax: price.tax,
          total: price.total,
          promoApplied: Boolean(promoCode) && price.totalDiscount > 0,
          durationMinutes: (base < 24 * 60 ? base : 30) + extras.minutes,
          turnaround: base >= 24 * 60 ? listing.duration : null,
          packages: ((listing.pricingTiers as any[]) || [])
            .filter((t) => t?.name && Number.isFinite(Number(t.price)))
            .map((t) => ({ id: String(t.id || t.name), name: String(t.name), price: Number(t.price), description: t.description || "", features: Array.isArray(t.features) ? t.features.filter(Boolean) : [] })),
          addons,
          deliveryMethod: listing.deliveryMethod,
          requiredClientInfo: listing.requiredClientInfo || [],
          terms: {
            allowPayOnSite: policies.allowPayOnSite,
            approvalNeeded: policies.confirmationMode === "MANUAL",
            openTime: policies.openTime,
            closeTime: policies.closeTime,
            allowCustomerReschedule: policies.allowCustomerReschedule,
            allowCustomerCancel: policies.allowCustomerCancel,
            changeCutoffHours: policies.changeCutoffHours,
          },
        },
      });
    } catch (error) {
      if (error instanceof PricingError) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      throw error;
    }
  },
  { requireAuth: false, requireRateLimit: true }
);
