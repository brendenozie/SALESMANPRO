/**
 * lib/properties/units.ts
 *
 * One answer to "is this unit vacant", and the website listing that follows it. Call `syncUnit` after anything that
 * changes a lease or an occupant; never write `HostelRoom.isAvailable` elsewhere.
 */
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { refreshPropertyPages } from "./leads";
import { getPropertyStage, isRental, propertyStatusFields } from "./propertyStatus";

/** Leases that hold a unit. */
export const LIVE_LEASE = ["ACTIVE", "EXPIRING_SOON"] as const;

/** A lease states the rent of its billing period. */
export const rentPerMonth = (lease: { rentAmount: number; paymentFrequency?: string | null }) =>
  Math.round((lease.rentAmount / (lease.paymentFrequency === "QUARTERLY" ? 3 : lease.paymentFrequency === "ANNUALLY" ? 12 : 1)) * 100) / 100;

export class PropertyError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function clearPropertyCaches(companyId: string) {
  await Promise.all(["rooms", "room-assignments", "blocks", "residents", "allocate", "fees", "fee", "property-analytics", "maintenance"].map((key) => cacheDel(`tenant:${companyId}:${key}:*`))).catch(() => {});
}

/** The units a listing advertises: the ones published on their own, or else every unit of the buildings linked to it. */
async function unitsOf(companyId: string, listingId: string) {
  const select = { id: true, roomNumber: true, type: true, floor: true, rentPerMonth: true, isAvailable: true } as const;
  const own = await prisma.hostelRoom.findMany({ where: { listingId, block: { companyId } }, select, take: 500 });
  if (own.length) return own;
  return prisma.hostelRoom.findMany({ where: { block: { companyId, propertyId: listingId } }, select, orderBy: { roomNumber: "asc" }, take: 500 });
}

/** A rental whose units are all let leaves the website, and returns when one is free. Drafts and archived ones are left alone. */
async function syncListing(companyId: string, listingId: string) {
  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: listingId, companyId },
    select: { id: true, status: true, listingMarketStatus: true, listingTransactionType: true, type: true },
  });
  if (!listing || !isRental(listing)) return;
  const units = await unitsOf(companyId, listingId);
  if (!units.length) return;
  const stage = getPropertyStage(listing);
  const vacant = units.some((u) => u.isAvailable);
  const next = !vacant && ["AVAILABLE", "UNDER_OFFER"].includes(stage) ? "RENTED" : vacant && stage === "RENTED" ? "AVAILABLE" : null;
  if (next) await prisma.marketplaceListings.update({ where: { id: listing.id }, data: propertyStatusFields(next) });
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, slug: true } });
  if (company) await refreshPropertyPages(company);
}

export async function syncUnit(companyId: string, roomId: string) {
  const room = await prisma.hostelRoom.findFirst({
    where: { id: roomId, block: { companyId } },
    select: { id: true, capacity: true, isAvailable: true, listingId: true, block: { select: { propertyId: true } }, _count: { select: { allocations: { where: { status: "ACTIVE" } } } } },
  });
  if (!room) return;
  const leases = await prisma.propertyLease.count({ where: { companyId, roomId, status: { in: [...LIVE_LEASE] } } });
  const vacant = leases === 0 && room._count.allocations < room.capacity;
  if (vacant !== room.isAvailable) await prisma.hostelRoom.update({ where: { id: room.id }, data: { isAvailable: vacant } });
  for (const id of new Set([room.listingId, room.block.propertyId].filter((x): x is string => Boolean(x)))) await syncListing(companyId, id);
  await clearPropertyCaches(companyId);
}

const BEDROOMS: Record<string, string> = {
  ONE_BEDROOM_APARTMENT: "1 Bedroom", TWO_BEDROOM_APARTMENT: "2 Bedroom", THREE_BEDROOM_APARTMENT: "3 Bedroom",
  FOUR_BEDROOM_APARTMENT: "4 Bedroom", FIVE_BEDROOM_APARTMENT: "5 Bedroom", SIX_BEDROOM_APARTMENT: "6 Bedroom",
};
export const unitTypeLabel = (type: string) => BEDROOMS[type] || type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, " ");

/** What the website shows about a listing's units. Never who lives there. */
export async function publicUnits(companyId: string, listingId: string) {
  const units = await unitsOf(companyId, listingId);
  if (!units.length) return null;
  return {
    total: units.length,
    vacant: units.filter((u) => u.isAvailable).length,
    units: units.map((u) => ({ id: u.id, name: u.roomNumber, type: unitTypeLabel(u.type), floor: u.floor, rent: u.rentPerMonth || null, available: u.isAvailable })),
  };
}

/** Puts a vacant unit on the website, or updates the listing it already has. */
export async function publishUnit(companyId: string, roomId: string) {
  const room = await prisma.hostelRoom.findFirst({ where: { id: roomId, block: { companyId } }, include: { block: { select: { id: true, name: true, propertyId: true } } } });
  if (!room) throw new PropertyError("Unit not found", 404);
  if (!room.isAvailable) throw new PropertyError("Only vacant units can be published");
  if (!(room.rentPerMonth > 0)) throw new PropertyError("Set the monthly rent of this unit first");
  const title = `${room.block.name} · Unit ${room.roomNumber}`;
  const price = { sellingPrice: room.rentPerMonth, finalPrice: room.rentPerMonth };
  // Units published before they kept a link are found by the name they were given.
  const existing = await prisma.marketplaceListings.findFirst({ where: { companyId, ...(room.listingId ? { id: room.listingId } : { name: title }) }, select: { id: true } });
  const building = room.block.propertyId && room.block.propertyId !== existing?.id
    ? await prisma.marketplaceListings.findFirst({ where: { id: room.block.propertyId, companyId }, select: { locationName: true, latitude: true, longitude: true, locationId: true, amenities: true, images: true, contactName: true, contact: true, email: true } })
    : null;
  const shared = { ...price, type: "For Rent", listingTransactionType: "RENT" as const, listingSystemStatus: "ACTIVE" as const, duration: "month", ...propertyStatusFields("AVAILABLE") };
  const listing = existing
    ? await prisma.marketplaceListings.update({ where: { id: existing.id }, data: shared })
    : await prisma.marketplaceListings.create({
        data: {
          ...shared, companyId, name: title, category: "property", subCategory: { name: "Rentals", type: "Real Estate" }, subCategoryName: "Rentals",
          description: `${unitTypeLabel(room.type)} unit in ${room.block.name}${room.floor === null ? "" : `, floor ${room.floor}`}.`,
          bedrooms: BEDROOMS[room.type] ? [{ type: BEDROOMS[room.type], price: room.rentPerMonth }] : [],
          ...(building ? { ...building, images: building.images as any[] } : {}),
        } as any,
      });
  await prisma.hostelRoom.update({ where: { id: room.id }, data: { listingId: listing.id } });
  // Publishing one unit used to claim the whole building's listing. Undo that when it is this one.
  if (room.block.propertyId === listing.id) await prisma.hostelBlock.update({ where: { id: room.block.id }, data: { propertyId: null } });
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, slug: true } });
  if (company) await refreshPropertyPages(company);
  await clearPropertyCaches(companyId);
  return { listing, created: !existing };
}
