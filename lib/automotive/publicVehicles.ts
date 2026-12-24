/**
 * lib/automotive/publicVehicles.ts
 *
 * What a visitor may see of a dealership's vehicles: search, filters, a single vehicle and the landing page figures.
 * Both website themes and the public API use it.
 */
import { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { applyDestinationQueryFilters } from "@/lib/website-builder/apply-list-destination-filters";
import { getVehicleStage, isVehicleRental, isVehicleVisible, readMileage, vehiclePrice } from "./vehicleStatus";

/** Never the buying price, reconditioning cost, margin, inspection notes or full VIN. */
export const PUBLIC_VEHICLE_SELECT = {
  id: true, companyId: true, name: true, description: true, longDescription: true, category: true, subCategoryName: true, productCategoryId: true,
  images: true, videos: true, sellingPrice: true, finalPrice: true, discount: true, make: true, model: true, trim: true, type: true, year: true,
  mileage: true, condition: true, color: true, engineType: true, engineSize: true, horsepower: true, torque: true, fuelType: true, fuelEconomy: true,
  transmission: true, drivetrain: true, logbookStatus: true, serviceHistory: true, previousOwners: true, accidentalHistory: true, tireCondition: true,
  warrantyPeriod: true, negotiable: true, financingAvailable: true, tradeIn: true, features: true, amenities: true, tags: true, inspectionVerified: true,
  locationName: true, contact: true, email: true, contactName: true, status: true, isAvailable: true, fulfillmentStatus: true, listingMarketStatus: true,
  listingTransactionType: true, isFeatured: true, isNewArrival: true, isOnOffer: true, createdAt: true, updatedAt: true,
} satisfies Prisma.marketplaceListingsSelect;

export type PublicVehicle = Prisma.marketplaceListingsGetPayload<{ select: typeof PUBLIC_VEHICLE_SELECT }> & { stage: string };

export const VEHICLES_PER_PAGE = 12;
/** Mileage is text, so it is compared here. A dealership lists far fewer than this. */
const MAX_COMPARED = 2000;

const text = (raw?: string) => (typeof raw === "string" ? raw.trim().slice(0, 100) : "");
const positive = (raw?: string) => {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? n : undefined;
};
const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });
const same = (value: string) => ({ equals: value, mode: "insensitive" as const });

type Row = { id: string; createdAt: Date | null; finalPrice: number | null; sellingPrice: number; year: number | null; mileage: string | null };
const last = Number.MAX_SAFE_INTEGER;
const newest = (a: Row, b: Row) => +new Date(b.createdAt || 0) - +new Date(a.createdAt || 0);
/** Vehicles without a price, year or mileage go last whichever way the list is sorted. */
const SORTS: Record<string, (a: Row, b: Row) => number> = {
  newest,
  priceAsc: (a, b) => (vehiclePrice(a) || last) - (vehiclePrice(b) || last),
  priceDesc: (a, b) => vehiclePrice(b) - vehiclePrice(a),
  yearDesc: (a, b) => (b.year || 0) - (a.year || 0),
  mileage: (a, b) => (readMileage(a.mileage) ?? last) - (readMileage(b.mileage) ?? last),
};

const STATUS_FIELDS = { status: true, isAvailable: true, fulfillmentStatus: true, listingMarketStatus: true } as const;

/** `sold` asks for sold vehicles; otherwise the ones on sale and the reserved ones, marked as reserved. */
export async function searchVehicles(companyId: string, q: Record<string, string | undefined>, pageSize = VEHICLES_PER_PAGE) {
  const and: Prisma.marketplaceListingsWhereInput[] = [];
  const where: Prisma.marketplaceListingsWhereInput = { companyId, itemType: "PRODUCT", status: "ACTIVE", AND: and };

  const category = text(q.category);
  if (isValidObjectId(category)) and.push({ productCategoryId: category });
  else if (category) and.push({ OR: [{ category: same(category) }, { subCategoryName: same(category) }, { type: same(category) }] });
  // Theme tiles link by body type or subcategory name.
  const body = text(q.vehicleType) || text(q.subcategory);
  if (body) and.push({ OR: [{ type: same(body) }, { subCategoryName: same(body) }, { category: same(body) }] });
  for (const field of ["make", "fuelType", "transmission", "condition", "drivetrain"] as const) if (text(q[field])) and.push({ [field]: same(text(q[field])) });
  if (text(q.model)) and.push({ model: contains(text(q.model)) });
  if (text(q.location)) and.push({ OR: [{ locationName: contains(text(q.location)) }, { locationName: contains(text(q.location).replace(/-/g, " ")) }] });
  // Every word must match somewhere, so "toyota diesel" finds a diesel Toyota.
  for (const word of text(q.search || q.query || q.q).split(/\s+/).filter(Boolean).slice(0, 6)) {
    and.push({
      OR: [
        ...(["name", "make", "model", "trim", "type", "fuelType", "locationName", "description"] as const).map((field) => ({ [field]: contains(word) })),
        ...(/^(19|20)\d\d$/.test(word) ? [{ year: Number(word) }] : []),
      ],
    });
  }
  if (["SALE", "RENT"].includes(q.transactionType || "")) and.push({ listingTransactionType: q.transactionType as "SALE" | "RENT" });
  if (q.featured === "true") and.push({ isFeatured: true });
  if (q.offers === "true") and.push({ isOnOffer: true });
  if (q.newArrivals === "true") and.push({ isNewArrival: true });
  if (q.financing === "true") and.push({ financingAvailable: true });
  const [minYear, maxYear] = [positive(q.minYear), positive(q.maxYear)];
  if (minYear || maxYear) and.push({ year: { ...(minYear ? { gte: minYear } : {}), ...(maxYear ? { lte: maxYear } : {}) } });
  applyDestinationQueryFilters(where as any, q);

  const candidates = await prisma.marketplaceListings.findMany({
    where,
    select: { id: true, createdAt: true, finalPrice: true, sellingPrice: true, year: true, mileage: true, ...STATUS_FIELDS },
    orderBy: { createdAt: "desc" },
    take: MAX_COMPARED,
  });
  const [minPrice, maxPrice, maxMileage] = [positive(q.minPrice), positive(q.maxPrice), positive(q.maxMileage)];
  const matches = candidates.filter((v) => {
    const stage = getVehicleStage(v);
    if (stage !== "AVAILABLE" && (stage !== "RESERVED" || q.available === "true")) return false;
    const price = vehiclePrice(v);
    if (minPrice && price < minPrice) return false;
    // A vehicle with no price is "price on request", not free.
    if (maxPrice && (!price || price > maxPrice)) return false;
    return !maxMileage || (readMileage(v.mileage) ?? last) <= maxMileage;
  });
  matches.sort(SORTS[q.sort || ""] || SORTS.newest);

  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.floor(positive(q.page) || 1)));
  const items = await loadVehicles(companyId, matches.slice((page - 1) * pageSize, page * pageSize).map((v) => v.id));
  return { items, total: matches.length, page, pages };
}

const present = <T extends { status?: any }>(row: T) => ({ ...row, stage: getVehicleStage(row as any) });

/** Vehicles by id, in that order, without the ones a visitor may not see. For comparing and saved vehicles. */
export async function loadVehicles(companyId: string, ids: string[]): Promise<PublicVehicle[]> {
  const wanted = ids.filter((id) => isValidObjectId(id)).slice(0, 60);
  if (!wanted.length) return [];
  const rows = await prisma.marketplaceListings.findMany({ where: { companyId, id: { in: wanted } }, select: PUBLIC_VEHICLE_SELECT });
  return wanted.map((id) => rows.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => Boolean(r && isVehicleVisible(r))).map(present);
}

/** One vehicle's page. Null for drafts, archived ones, vehicles under inspection and other companies' stock. */
export async function findPublicVehicle(companyId: string, id: string): Promise<PublicVehicle | null> {
  return (await loadVehicles(companyId, [id]))[0] || null;
}

export async function findSimilarVehicles(companyId: string, vehicle: PublicVehicle, take = 3): Promise<PublicVehicle[]> {
  const rows = await prisma.marketplaceListings.findMany({
    where: { companyId, itemType: "PRODUCT", status: "ACTIVE", isAvailable: true, id: { not: vehicle.id }, listingTransactionType: vehicle.listingTransactionType },
    select: PUBLIC_VEHICLE_SELECT,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const price = vehiclePrice(vehicle);
  const equal = (a?: string | null, b?: string | null) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());
  const score = (v: (typeof rows)[number]) =>
    (equal(v.make, vehicle.make) ? 3 : 0) + (equal(v.type, vehicle.type) ? 2 : 0) + (price && Math.abs(vehiclePrice(v) - price) <= price * 0.3 ? 2 : 0) + (equal(v.fuelType, vehicle.fuelType) ? 1 : 0);
  return rows.filter((v) => getVehicleStage(v) === "AVAILABLE" && score(v) >= 2).sort((a, b) => score(b) - score(a)).slice(0, take).map(present);
}

/** Choices for the filters and real figures for the landing page, from the vehicles on show. */
export async function getVehicleFacets(companyId: string) {
  const rows = (await prisma.marketplaceListings.findMany({
    where: { companyId, itemType: "PRODUCT", status: "ACTIVE" },
    select: { make: true, model: true, type: true, fuelType: true, transmission: true, condition: true, locationName: true, finalPrice: true, sellingPrice: true, listingTransactionType: true, ...STATUS_FIELDS },
    take: MAX_COMPARED,
  })).filter((v) => ["AVAILABLE", "RESERVED"].includes(getVehicleStage(v)));

  const count = (pick: (v: (typeof rows)[number]) => string | null) => {
    const seen = new Map<string, { name: string; count: number; prices: number[] }>();
    for (const v of rows) {
      const name = pick(v)?.trim();
      if (!name) continue;
      const entry = seen.get(name.toLowerCase()) || { name, count: 0, prices: [] };
      entry.count++;
      if (vehiclePrice(v) && !isVehicleRental(v)) entry.prices.push(vehiclePrice(v));
      seen.set(name.toLowerCase(), entry);
    }
    return [...seen.values()]
      .map(({ name, count, prices }) => ({ name, count, avgPrice: prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0 }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };
  return {
    total: rows.length,
    hasRentals: rows.some(isVehicleRental),
    hasSales: rows.some((v) => !isVehicleRental(v)),
    makes: count((v) => v.make),
    bodyTypes: count((v) => v.type),
    fuelTypes: count((v) => v.fuelType),
    transmissions: count((v) => v.transmission),
    conditions: count((v) => v.condition),
    locations: count((v) => v.locationName),
  };
}
export type VehicleFacets = Awaited<ReturnType<typeof getVehicleFacets>>;
