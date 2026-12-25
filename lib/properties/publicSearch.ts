/**
 * lib/properties/publicSearch.ts
 *
 * What a visitor may see of a company's properties: search, a single property, and the figures on the landing page.
 */
import { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { applyDestinationQueryFilters } from "@/lib/website-builder/apply-list-destination-filters";
import { countBedrooms, isPropertyVisible, isRental } from "./propertyStatus";

/** Open for business: the same rule as `isPropertyOpen`. */
const OPEN: Prisma.marketplaceListingsWhereInput = {
  status: "ACTIVE",
  isAvailable: true,
  listingMarketStatus: { in: ["AVAILABLE", "UNDER_OFFER"] },
};

/** Never the buying price, margin or commission. */
export const PUBLIC_PROPERTY_SELECT = {
  id: true, companyId: true, name: true, description: true, longDescription: true, category: true, subCategoryName: true,
  productCategoryId: true, images: true, videos: true, sellingPrice: true, finalPrice: true, discount: true, type: true, duration: true,
  bedrooms: true, studios: true, bathrooms: true, area: true, amenities: true, features: true, tags: true, year: true,
  location: true, locationName: true, latitude: true, longitude: true, contact: true, email: true, contactName: true,
  status: true, isAvailable: true, isFeatured: true, isNewArrival: true, isOnOffer: true, providerRating: true, categoryAttributes: true,
  listingMarketStatus: true, listingTransactionType: true, createdAt: true, updatedAt: true,
} satisfies Prisma.marketplaceListingsSelect;

const SORTS: Record<string, (a: any, b: any) => number> = {
  newest: (a, b) => +new Date(b.createdAt || 0) - +new Date(a.createdAt || 0),
  "price-asc": (a, b) => (a.finalPrice || 0) - (b.finalPrice || 0),
  "price-desc": (a, b) => (b.finalPrice || 0) - (a.finalPrice || 0),
};
export const PAGE_SIZE = 12;
/** Bedrooms and size are not stored as numbers, so they are compared here. One agency lists far fewer than this. */
const MAX_COMPARED = 2000;

const positive = (raw?: string) => {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? n : undefined;
};
const text = (raw?: string) => (typeof raw === "string" ? raw.trim().slice(0, 100) : "");
const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });

export async function searchProperties(companyId: string, q: Record<string, string | undefined>) {
  const and: Prisma.marketplaceListingsWhereInput[] = [];
  const where: Prisma.marketplaceListingsWhereInput = { companyId, ...OPEN, AND: and };

  if (isValidObjectId(q.categoryId)) and.push({ productCategoryId: q.categoryId });
  else if (text(q.category)) and.push({ OR: [{ category: contains(text(q.category)) }, { subCategoryName: contains(text(q.category)) }] });
  if (text(q.subcategory)) and.push({ subCategoryName: { equals: text(q.subcategory), mode: "insensitive" } });
  // Links carry a slug ("kiambu-road"), people type a name.
  if (text(q.location)) and.push({ OR: [{ locationName: contains(text(q.location)) }, { locationName: contains(text(q.location).replace(/-/g, " ")) }] });
  if (text(q.q)) and.push({ OR: (["name", "description", "locationName", "subCategoryName"] as const).map((field) => ({ [field]: contains(text(q.q)) })) });
  if (text(q.amenity)) and.push({ amenities: { has: text(q.amenity) } });
  if (q.featured === "true") and.push({ isFeatured: true });
  const min = positive(q.minPrice);
  const max = positive(q.maxPrice);
  if (min || max) and.push({ finalPrice: { ...(min ? { gte: min } : {}), ...(max ? { lte: max } : {}) } });
  if (isValidObjectId(q.agent)) {
    const agent = await prisma.salesAgent.findFirst({ where: { id: q.agent, companyId }, select: { user: { select: { email: true, name: true } } } });
    and.push(agent?.user ? listedBy(agent.user) : { id: { in: [] } });
  }
  applyDestinationQueryFilters(where as any, q);

  const candidates = await prisma.marketplaceListings.findMany({
    where,
    select: { id: true, createdAt: true, finalPrice: true, bedrooms: true, bathrooms: true, area: true, type: true, listingTransactionType: true },
    orderBy: { createdAt: "desc" },
    take: MAX_COMPARED,
  });
  const beds = positive(q.bedrooms);
  const baths = positive(q.bathrooms);
  const minArea = positive(q.minArea);
  const number = (raw: any) => parseFloat(String(raw ?? "").replace(/,/g, "")) || 0;
  const matches = candidates.filter((p) =>
    (!["SALE", "RENT"].includes(q.transaction || "") || isRental(p) === (q.transaction === "RENT")) &&
    (!beds || (countBedrooms(p.bedrooms) || 0) >= beds) &&
    (!baths || number(p.bathrooms) >= baths) &&
    (!minArea || number(p.area) >= minArea));
  matches.sort(SORTS[q.sort || ""] || SORTS.newest);

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(positive(q.page) || 1)));
  const ids = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => p.id);
  const rows = ids.length ? await prisma.marketplaceListings.findMany({ where: { companyId, id: { in: ids } }, select: PUBLIC_PROPERTY_SELECT }) : [];
  return { items: ids.map((id) => rows.find((r) => r.id === id)!).filter(Boolean), total: matches.length, page, pages };
}

/** One property's page. Null for drafts, archived ones and other companies' listings. */
export async function findPublicProperty(companyId: string, id: string) {
  if (!isValidObjectId(id)) return null;
  const property = await prisma.marketplaceListings.findFirst({ where: { id, companyId }, select: PUBLIC_PROPERTY_SELECT });
  return property && isPropertyVisible(property) ? property : null;
}

export async function findSimilarProperties(companyId: string, property: any, take = 3) {
  const near = [
    ...(property.locationName ? [{ locationName: property.locationName }] : []),
    ...(property.subCategoryName ? [{ subCategoryName: property.subCategoryName }] : []),
  ];
  if (!near.length) return [];
  const rows = await prisma.marketplaceListings.findMany({
    where: { companyId, ...OPEN, id: { not: property.id }, OR: near },
    select: PUBLIC_PROPERTY_SELECT,
    orderBy: { createdAt: "desc" },
    take: 24,
  });
  // Someone buying is not looking for a rental.
  return rows.filter((row) => isRental(row) === isRental(property)).slice(0, take);
}

/** Which listings belong to an agent: the contact on the listing, as the Agents page counts them. */
export function listedBy(user: { email?: string | null; name?: string | null }): Prisma.marketplaceListingsWhereInput {
  const or = [
    ...(user.email ? [{ email: { equals: user.email, mode: "insensitive" as const } }] : []),
    ...(user.name ? [{ contactName: { equals: user.name, mode: "insensitive" as const } }] : []),
  ];
  return or.length ? { OR: or } : { id: { in: [] } };
}

export interface PropertyInsights {
  /** How many can be rented and bought now. */
  open: { rent: number; sale: number };
  /** By lower-case location name. */
  locations: Record<string, { listings: number; avgPrice: number; perMonth: boolean }>;
  /** By SalesAgent id. */
  agents: Record<string, { listings: number }>;
}

/** Real figures for the location and agent cards on the landing page. */
export async function getPropertyInsights(companyId: string): Promise<PropertyInsights> {
  const [listings, agents] = await Promise.all([
    prisma.marketplaceListings.findMany({ where: { companyId, ...OPEN }, select: { locationName: true, finalPrice: true, type: true, listingTransactionType: true, email: true, contactName: true }, take: MAX_COMPARED }),
    prisma.salesAgent.findMany({ where: { companyId, isActive: true }, select: { id: true, user: { select: { email: true, name: true } } }, take: 200 }),
  ]);
  const same = (a?: string | null, b?: string | null) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());
  // A monthly rent and a sale price cannot be averaged. Sales count when a location has any.
  const totals: Record<string, { listings: number; sale: number[]; rent: number[] }> = {};
  const average = (prices: number[]) => (prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0);
  for (const l of listings) {
    const key = l.locationName?.trim().toLowerCase();
    if (!key) continue;
    const t = (totals[key] ||= { listings: 0, sale: [], rent: [] });
    t.listings++;
    if (l.finalPrice) (isRental(l) ? t.rent : t.sale).push(l.finalPrice);
  }
  const rent = listings.filter(isRental).length;
  return {
    open: { rent, sale: listings.length - rent },
    locations: Object.fromEntries(Object.entries(totals).map(([k, t]) => [k, { listings: t.listings, avgPrice: average(t.sale.length ? t.sale : t.rent), perMonth: !t.sale.length && t.rent.length > 0 }])),
    agents: Object.fromEntries(agents.map((a) => [a.id, { listings: listings.filter((l) => same(l.email, a.user?.email) || same(l.contactName, a.user?.name)).length }])),
  };
}
