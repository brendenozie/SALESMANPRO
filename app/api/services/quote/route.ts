/**
 * app/api/services/quote/route.ts
 *
 * Public price and booking terms for one service. Uses the same pricing engine as the checkout, so the
 * price a customer sees is the price they are charged.
 *
 * `items=<id>:<quantity>,...` prices a basket, for example the garments in a dry cleaning order.
 */
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { calculateOrderPricing, getServiceAddons, PricingError, serviceListPrice } from "@/lib/pricing";
import { parseDurationStringToMinutes } from "@/lib/services/availabilityEngine";
import { normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { daysToReady } from "@/lib/services/returnVisit";
import { isHiddenListing } from "@/lib/marketplace/hiddenListings";

const isId = (v: string | null): v is string => Boolean(v && /^[0-9a-fA-F]{24}$/.test(v));

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const basket = [
      ...(searchParams.get("items") || "").split(",").filter(Boolean).reduce((all, part) => {
        const [id, n] = part.split(":");
        return all.set(id, Math.min(99, (all.get(id) || 0) + Math.max(1, Math.floor(Number(n)) || 1)));
      }, new Map<string, number>()),
    ].slice(0, 30);
    if (basket.some(([id]) => !isId(id))) return NextResponse.json({ success: false, error: "Unknown service." }, { status: 400 });
    const serviceId = basket[0]?.[0] || searchParams.get("serviceId");
    if (!isId(companyId) || !isId(serviceId)) {
      return NextResponse.json({ success: false, error: "Unknown service." }, { status: 400 });
    }
    const [listing, company, addons] = await Promise.all([
      prisma.marketplaceListings.findFirst({
        where: { id: serviceId, companyId },
        select: { id: true, status: true, name: true, duration: true, isAvailable: true, sellingPrice: true, finalPrice: true, startDealDate: true, endDealDate: true, pricingTiers: true, images: true, deliveryMethod: true, requiredClientInfo: true },
      }),
      prisma.company.findUnique({ where: { id: companyId }, select: { currency: true, serviceBookingPolicies: true } }),
      prisma.serviceAddon.findMany({
        where: { companyId, isActive: true, OR: [{ marketplaceListingId: serviceId }, { marketplaceListingId: null }, { marketplaceListingId: { isSet: false } }] },
        select: { id: true, name: true, description: true, price: true, durationMinutes: true },
        orderBy: { name: "asc" },
        take: 30,
      }),
    ]);
    if (!listing || isHiddenListing(listing) || !company) return NextResponse.json({ success: false, error: "This service is no longer offered." }, { status: 404 });

    const tierId = searchParams.get("tierId") || undefined;
    const selectedAddons = (searchParams.get("addons") || "")
      .split(",")
      .filter(Boolean)
      .map((part) => ({ addonId: part.split(":")[0], quantity: Number(part.split(":")[1]) || 1 }));
    const promoCode = searchParams.get("promoCode")?.trim() || undefined;
    try {
      const others = basket.length
        ? await prisma.marketplaceListings.findMany({
            where: { id: { in: basket.map(([id]) => id) }, companyId },
            select: { id: true, name: true, status: true, duration: true, isAvailable: true, sellingPrice: true, finalPrice: true, startDealDate: true, endDealDate: true, images: true },
          })
        : [];
      const lines = basket.map(([id, quantity]) => ({ row: others.find((l) => l.id === id), quantity }));
      const gone = lines.find((l) => !l.row || isHiddenListing(l.row) || l.row.isAvailable === false);
      if (gone) return NextResponse.json({ success: false, error: `${gone.row?.name || "One of these services"} is not offered right now. Please remove it.` }, { status: 409 });
      // The slowest item decides when a basket is ready.
      const slowest = lines.map((l) => ({ text: l.row!.duration, minutes: parseDurationStringToMinutes(l.row!.duration) || 0 })).sort((a, b) => b.minutes - a.minutes)[0];
      const [price, extras] = await Promise.all([
        calculateOrderPricing({
          companyId,
          isServiceOrder: true,
          serviceArea: searchParams.get("area")?.trim() || undefined,
          promoCode,
          // The placeholder date marks this as an appointment for services saved without a type.
          items: basket.length
            ? basket.map(([id, quantity], i) => ({ marketplaceListingId: id, quantity, date: "quote", ...(i ? {} : { selectedAddons }) }))
            : [{ marketplaceListingId: serviceId, quantity: 1, date: "quote", tierId, selectedAddons }],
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
          areaFee: price.shipping,
          total: price.total,
          // The slowest item, in whole days: a return cannot be sooner.
          daysToReady: daysToReady(slowest?.minutes ?? base),
          promoApplied: Boolean(promoCode) && price.totalDiscount > 0,
          // Work measured in days happens after the visit, so only the visit itself is in the diary.
          durationMinutes:
            Math.max(base < 24 * 60 ? base : 30, lines.reduce((sum, l) => { const m = parseDurationStringToMinutes(l.row!.duration) || 0; return sum + (m < 24 * 60 ? m * l.quantity : 0); }, 0)) + extras.minutes,
          turnaround: slowest ? (slowest.minutes >= 24 * 60 ? slowest.text : null) : base >= 24 * 60 ? listing.duration : null,
          items: lines.map((l) => ({ id: l.row!.id, name: l.row!.name, quantity: l.quantity, price: serviceListPrice(l.row!) })),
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
            places: policies.servicePlaces,
            areas: policies.serviceAreas,
            freeAreaFeeOver: policies.freeAreaFeeOver,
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
