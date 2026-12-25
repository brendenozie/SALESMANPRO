import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { isPropertyOpen, isPropertyVisible, isShortStay } from "@/lib/properties/propertyStatus";
import { heldStays, overlaps } from "@/lib/properties/stays";
import { computeStayPricing, resolvePropertyVariant } from "@/lib/properties/variantBooking";

const refuse = (error: string, status = 400) => NextResponse.json({ success: false, error, message: error }, { status });

/** Which nights of a short stay are taken, and what some dates cost. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> | { id: string } }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return refuse("Too many requests", 429);
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) return refuse("Invalid ID format");
    const listing = await prisma.marketplaceListings.findUnique({
      where: { id },
      select: { id: true, name: true, isAvailable: true, status: true, listingMarketStatus: true, listingTransactionType: true, type: true, sellingPrice: true, finalPrice: true, duration: true, companyId: true, bedrooms: true, studios: true, company: { select: { currency: true } } },
    });
    if (!listing?.companyId || !isPropertyVisible(listing)) return refuse("Property not found", 404);
    if (!isShortStay(listing)) return refuse("This property is not let by the night. Send an inquiry or apply for it instead", 409);

    const query = req.nextUrl.searchParams;
    const { variant, error } = resolvePropertyVariant(listing, query.get("variant"));
    if (error) return refuse(error);
    const rate = (variant && variant.price > 0 ? variant.price : null) ?? (listing.finalPrice || listing.sellingPrice || 0);
    const held = await heldStays(prisma, listing.companyId, listing.id, variant);
    const currency = listing.company?.currency || "KES";
    let isAvailable = isPropertyOpen(listing) && rate > 0;
    let pricing: any = { nightlyRate: rate, currency };

    const from = query.get("checkIn");
    const to = query.get("checkOut");
    if (from && to) {
      const start = new Date(from);
      const end = new Date(to);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) return refuse("Invalid date format for checkIn or checkOut");
      if (start >= end) return refuse("Check-out must be after check-in");
      if (held.some((b) => overlaps(b, start, end))) isAvailable = false;
      pricing = { ...computeStayPricing(rate, start, end), currency };
    }
    const day = (d: Date) => d.toISOString().slice(0, 10);
    return NextResponse.json({
      success: true, propertyId: listing.id, propertyName: listing.name, selectedVariant: variant, isAvailable,
      bookedRanges: held.map((b) => ({ start: day(b.startDate), end: day(b.endDate) })), pricing,
    });
  } catch (error) {
    console.error("[PROPERTY_AVAILABILITY_ERROR]", error);
    return refuse("Could not check the dates. Please try again", 500);
  }
}
