/**
 * lib/travel/publicTravel.ts
 *
 * What a travel business shows the public. Supplier costs, view counts, staff notes and drafts never leave here.
 */
import prisma from "@/server/db/prismadb";
import { extractListingId } from "@/lib/ghuba-slug";
import { travelToken } from "./travelNotifications";
import { conversationOf, entriesOf, moneyOf, referenceOf, refundToSettle } from "./bookingRules";
import { payableNow } from "./payments";

export const LIVE_PACKAGE = { status: { in: ["ACTIVE" as const, "FEATURED" as const] } };

const DEPARTURE = { id: true, departureDate: true, returnDate: true, cutoffDate: true, totalCapacity: true, bookedSeats: true, priceOverride: true, status: true } as const;
const PLACE = { id: true, name: true, country: true, continent: true, slug: true } as const;
export const PUBLIC_PACKAGE = {
  id: true, name: true, slug: true, description: true, longDescription: true, duration: true, durationDays: true, durationNights: true, category: true, tourType: true,
  minParticipants: true, maxParticipants: true, price: true, childPrice: true, currency: true, departureLocation: true, returnLocation: true, difficulty: true,
  inclusions: true, exclusions: true, highlights: true, itinerary: true, cancellationPolicy: true, bookingMode: true, depositPercent: true, seasonalPricing: true,
  groupDiscounts: true, status: true, imageUrl: true, images: true, createdAt: true, destinationIds: true,
} as const;

/** Departures still open to the public, soonest first. */
const upcoming = () => {
  const now = new Date();
  return {
    where: { departureDate: { gt: now }, status: { in: ["OPEN", "FULL"] } },
    orderBy: { departureDate: "asc" as const },
    take: 60,
    select: DEPARTURE,
  };
};

type Place = { id: string; name: string; country: string; continent: string; slug: string; tourPackageId: string | null };
/** Published places. A place on several packages is linked to one of them only, so `destinationIds` counts too. */
const placesOf = (companyId: string) =>
  prisma.destination.findMany({ where: { companyId, published: true }, select: { ...PLACE, tourPackageId: true }, take: 500 });

function present({ destinationIds, ...pkg }: any, places: Place[], rating?: { average: number; count: number }) {
  const now = new Date();
  return {
    ...pkg,
    destinations: places.filter((d) => d.tourPackageId === pkg.id || destinationIds?.includes(d.id)).map(({ tourPackageId: _link, ...d }) => d),
    images: pkg.images?.length ? pkg.images : pkg.imageUrl ? [pkg.imageUrl] : [],
    createdAt: undefined,
    rating: rating?.count ? rating.average : null,
    reviewCount: rating?.count || 0,
    departures: (pkg.departures || [])
      .filter((d: any) => !d.cutoffDate || new Date(d.cutoffDate) > now)
      .map((d: any) => ({
        id: d.id,
        departureDate: new Date(d.departureDate).toISOString(),
        returnDate: d.returnDate ? new Date(d.returnDate).toISOString() : null,
        priceOverride: d.priceOverride,
        status: d.status,
        remainingSeats: d.status === "OPEN" ? Math.max(0, d.totalCapacity - d.bookedSeats) : 0,
      })),
  };
}
export type PublicPackage = ReturnType<typeof present>;

async function ratingsOf(companyId: string) {
  const rows = await prisma.tourReview.groupBy({ by: ["tourPackageId"], where: { companyId, status: "PUBLISHED" }, _avg: { rating: true }, _count: { rating: true } });
  return new Map(rows.map((r) => [r.tourPackageId, { average: Math.round((r._avg.rating || 0) * 10) / 10, count: r._count.rating }]));
}

export interface PackageFilters {
  search?: string;
  category?: string;
  /** Id, address or name of a destination. */
  destination?: string;
  /** Leaves on or after this day. */
  date?: string;
  guests?: number;
  maxPrice?: number;
  sort?: string;
}

export async function listPublicPackages(companyId: string, filters: PackageFilters = {}) {
  const [rows, ratings, places] = await Promise.all([
    prisma.tourPackage.findMany({
      where: { companyId, ...LIVE_PACKAGE },
      select: { ...PUBLIC_PACKAGE, departures: upcoming() },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    ratingsOf(companyId),
    placesOf(companyId),
  ]);
  const has = (value: unknown, term: string) => String(value || "").toLowerCase().includes(term);
  const same = (value: unknown, term: string) => String(value || "").toLowerCase() === term;
  const search = filters.search?.trim().toLowerCase();
  const category = filters.category?.trim().toLowerCase();
  const destination = filters.destination?.trim().toLowerCase();
  const from = filters.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date) ? new Date(filters.date) : null;
  const guests = Number(filters.guests) > 0 ? Number(filters.guests) : 0;
  const maxPrice = Number(filters.maxPrice) > 0 ? Number(filters.maxPrice) : 0;

  const items = rows.map((r) => present(r, places, ratings.get(r.id))).filter((p: any) => {
    if (search && ![p.name, p.description, p.category, p.departureLocation, ...p.destinations.flatMap((d: any) => [d.name, d.country])].some((v) => has(v, search))) return false;
    if (category && !same(p.category, category)) return false;
    if (destination && !p.destinations.some((d: any) => same(d.id, destination) || same(d.slug, destination) || has(d.name, destination) || same(d.country, destination) || same(d.continent, destination))) return false;
    if (maxPrice && p.price > maxPrice) return false;
    if (guests && ((p.minParticipants || 1) > guests || (p.maxParticipants && p.maxParticipants < guests))) return false;
    // A package without a timetable travels on any day.
    if ((from || guests) && p.departures.length > 0 && !p.departures.some((d: any) => (!from || new Date(d.departureDate) >= from) && d.remainingSeats >= Math.max(1, guests))) return false;
    return true;
  });
  const order: Record<string, (a: any, b: any) => number> = {
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    rating: (a, b) => (b.rating || 0) - (a.rating || 0),
  };
  if (filters.sort && order[filters.sort]) items.sort(order[filters.sort]);
  else items.sort((a: any, b: any) => Number(b.status === "FEATURED") - Number(a.status === "FEATURED"));
  const categories = [...new Set(rows.map((r) => r.category?.trim()).filter(Boolean))].sort() as string[];
  return { items, categories };
}

/** One live package by id, by address, or by the address with the id at its end. */
export async function getPublicPackage(companyId: string, idOrSlug: string) {
  const id = extractListingId(idOrSlug);
  const isId = /^[0-9a-f]{24}$/i.test(id);
  const row = await prisma.tourPackage.findFirst({
    where: { companyId, ...LIVE_PACKAGE, OR: [...(isId ? [{ id }] : []), { slug: idOrSlug }] },
    select: { ...PUBLIC_PACKAGE, departures: upcoming() },
  });
  if (!row) return null;
  const [rating, places] = await Promise.all([
    prisma.tourReview.aggregate({ where: { companyId, tourPackageId: row.id, status: "PUBLISHED" }, _avg: { rating: true }, _count: { rating: true } }),
    placesOf(companyId),
  ]);
  return present(row, places, { average: Math.round((rating._avg.rating || 0) * 10) / 10, count: rating._count.rating });
}

/** Everything the home page shows besides packages. Each list is empty until the store adds records. */
export async function getTravelHome(companyId: string) {
  const [packages, destinations, videos] = await Promise.all([
    listPublicPackages(companyId),
    prisma.destination.findMany({
      where: { companyId, published: true },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: { ...PLACE, description: true, images: true, bannerImage: true },
    }),
    prisma.content.findMany({
      where: { companyId, contentType: "VIDEO", published: true, contentUrl: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: { id: true, title: true, location: true, duration: true, category: true, contentUrl: true, thumbnailUrl: true, price: true },
    }),
  ]);
  return {
    packages: packages.items,
    categories: packages.categories,
    destinations: destinations.map((d) => ({
      id: d.id, name: d.name, country: d.country, slug: d.slug, image: d.bannerImage || d.images[0] || "",
      packages: packages.items.filter((p: any) => p.destinations.some((x: any) => x.id === d.id)).length,
    })),
    // Something sold elsewhere must not be playable from here.
    videos: videos.filter((v) => !v.price).map((v) => ({ id: v.id, title: v.title, location: v.location, duration: v.duration, category: v.category, videoUrl: v.contentUrl, thumbnail: v.thumbnailUrl })),
  };
}

/** What a customer sees of their own booking. */
export function presentBooking(companyId: string, b: any) {
  const started = b.startDate && new Date(b.startDate) <= new Date();
  return {
    id: b.id,
    bookingRef: referenceOf(b),
    token: travelToken(companyId, b),
    title: b.title || b.tourPackage?.name || "Your trip",
    status: b.status,
    startDate: b.startDate,
    endDate: b.endDate,
    adultsCount: b.adultsCount ?? 1,
    childrenCount: b.childrenCount ?? 0,
    travelers: Array.isArray(b.travelers) ? b.travelers.map((t: any) => ({ fullName: t?.fullName || "", type: t?.type || "ADULT" })) : [],
    contactName: b.contactName,
    currency: b.currency || "KES",
    totalPrice: b.totalPrice || 0,
    discountAmount: b.discountAmount || 0,
    ...moneyOf(b),
    refundPending: refundToSettle(b),
    cancellationReason: b.cancellationReason,
    holdExpiresAt: b.status === "PENDING" ? b.holdExpiresAt : null,
    payable: payableNow(b),
    canCancel: ["PENDING", "CONFIRMED"].includes(b.status) && !started,
    canReview: b.status === "COMPLETED" && Boolean(b.tourPackageId),
    payments: entriesOf(b).filter((p) => p.status === "PAID" || p.method === "MPESA").map((p) => ({ type: p.type, reference: p.receipt || (p.collectedBy === "STAFF" ? "" : p.ref), method: p.method, amount: p.amount, status: p.status, at: p.settledAt || p.at })),
    messages: conversationOf(b),
    tourPackage: b.tourPackage ? { id: b.tourPackage.id, name: b.tourPackage.name, imageUrl: b.tourPackage.imageUrl, departureLocation: b.tourPackage.departureLocation, cancellationPolicy: b.tourPackage.cancellationPolicy, itinerary: b.tourPackage.itinerary } : null,
    departure: b.departure ? { status: b.departure.status, guideName: b.departure.guideName } : null,
    destination: b.destination ? { name: b.destination.name, country: b.destination.country } : null,
  };
}
export type CustomerBooking = ReturnType<typeof presentBooking>;

export const BOOKING_FOR_CUSTOMER = {
  tourPackage: { select: { id: true, name: true, imageUrl: true, departureLocation: true, cancellationPolicy: true, itinerary: true } },
  departure: { select: { status: true, guideName: true } },
  destination: { select: { name: true, country: true } },
} as const;
