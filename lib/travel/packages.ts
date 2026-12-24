/** lib/travel/packages.ts: what the store may save on a tour package. */
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";

const text = (max: number) => z.string().trim().max(max).nullish();
const whole = (min: number, max = 10_000) => z.coerce.number().int().min(min).max(max);
/** Number fields arrive as "" when they are cleared. */
const amount = z.preprocess((v) => (v === "" ? null : v), z.union([z.null(), z.coerce.number().min(0).max(1e10)]).optional());
const list = z.array(z.string().trim().max(500)).max(100).transform((items) => items.filter(Boolean));
const day = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date");

export const packageFields = z.object({
  name: z.string().trim().min(1, "Enter a name").max(200),
  description: z.string().trim().min(1, "Enter a short description").max(2000),
  longDescription: text(20_000),
  duration: z.string().trim().min(1, "Enter how long the trip takes").max(100),
  durationDays: whole(1, 1000),
  durationNights: whole(0, 1000),
  category: text(100),
  tourType: text(40),
  minParticipants: whole(1),
  maxParticipants: whole(1),
  price: z.coerce.number({ invalid_type_error: "Enter a price" }).min(0, "The price cannot be negative").max(1e10),
  childPrice: amount,
  currency: z.string().trim().length(3, "Use a three-letter currency, for example KES").toUpperCase(),
  departureLocation: text(200),
  returnLocation: text(200),
  difficulty: text(60),
  inclusions: list,
  exclusions: list,
  highlights: list,
  itinerary: z.array(z.object({}).passthrough()).max(200),
  cancellationPolicy: text(10_000),
  bookingMode: z.enum(["INSTANT", "REQUEST_TO_BOOK", "DEPOSIT"]),
  depositPercent: z.coerce.number().min(0).max(100, "The deposit cannot be more than 100%"),
  seasonalPricing: z.array(z.object({
    id: z.string().optional(), label: text(100), startDate: day, endDate: day,
    priceMultiplier: amount, fixedAdultPrice: amount, fixedChildPrice: amount,
  }).refine((r) => new Date(r.startDate) <= new Date(r.endDate), "A season cannot end before it starts")).max(50),
  groupDiscounts: z.array(z.object({ minTravelers: whole(2), discountPercent: z.coerce.number().min(0).max(90) })).max(20),
  supplierCost: amount,
  status: z.enum(["ACTIVE", "INACTIVE", "FEATURED", "DRAFT", "ARCHIVED"]),
  imageUrl: z.string().trim().min(1, "Add a picture").max(2000),
  images: z.array(z.string().trim().max(2000)).max(40).transform((items) => items.filter(Boolean)),
  destinationIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(50),
}).partial();

export function packageProblem(p: { minParticipants?: number | null; maxParticipants?: number | null; bookingMode?: string | null; depositPercent?: number | null }) {
  if (p.minParticipants && p.maxParticipants && p.minParticipants > p.maxParticipants) return "The smallest group cannot be larger than the largest";
  if (p.bookingMode === "DEPOSIT" && !((p.depositPercent || 0) > 0 && (p.depositPercent || 0) < 100)) return "Set the deposit between 1% and 99%, or take the full amount";
  return null;
}

/** An address no other package of this store uses. */
export async function packageSlug(companyId: string, name: string, exceptId?: string) {
  const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "package";
  const taken = await prisma.tourPackage.findFirst({ where: { companyId, slug: base, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  return taken ? `${base}-${Date.now().toString(36)}` : base;
}

/** The website and the admin lists show a change at once. */
export async function clearTravelCaches(companyId: string) {
  await Promise.all([
    cacheDel(`tenant:${companyId}:travel-packages:*`),
    cacheDel(`tenant:${companyId}:destinations:*`),
    cacheDel(`tenant:${companyId}:travel:*`),
    revalidateCompanyCache(companyId),
  ].map((work) => Promise.resolve(work).catch(() => {})));
}
