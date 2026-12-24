/**
 * lib/travel/adminBookings.ts
 *
 * Bookings as the store's screens see them, and the shape of what those screens may send.
 */
import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import prisma from "@/server/db/prismadb";
import { ACCOUNT_ID, withAccounts } from "./accounts";
import { TravelError } from "./bookings";
import { conversationOf, dayOf, entriesOf, moneyOf, referenceOf, refundToSettle, TRAVEL_BOOKING_TYPES } from "./bookingRules";
import { updatesOf } from "./travelNotifications";

export const BOOKING_FOR_STAFF = {
  client: ACCOUNT_ID,
  consumer: ACCOUNT_ID,
  tourPackage: { select: { name: true } },
  departure: { select: { departureDate: true, returnDate: true, status: true, guideId: true, guideName: true } },
  destination: { select: { name: true } },
} as const;

const id = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");
const optionalId = z.union([id, z.literal("")]).nullish();
const text = (max: number) => z.string().trim().max(max).nullish();
const day = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date").transform((v) => new Date(v));
const count = (min: number) => z.coerce.number().int().min(min).max(500);

export const bookingFields = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200),
  description: text(2000),
  bookingType: z.enum(TRAVEL_BOOKING_TYPES),
  startDate: day,
  endDate: day,
  totalPrice: z.coerce.number().min(0, "The price cannot be negative").max(1e10),
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"]),
  clientId: optionalId,
  tourPackageId: optionalId,
  departureId: optionalId,
  destinationId: optionalId,
  assignedToId: optionalId,
  adultsCount: count(1),
  childrenCount: count(0),
  travelers: z.array(z.object({
    fullName: z.string().trim().max(150),
    type: z.enum(["ADULT", "CHILD"]).default("ADULT"),
    email: text(254), phone: text(40), dietaryOrAccessibility: text(500),
  })).max(500),
  contactName: text(150),
  contactEmail: z.union([z.string().trim().email("Enter a valid email address").max(254), z.literal("")]).nullish(),
  contactPhone: text(40),
  specialRequests: text(3000),
  notes: text(5000),
  currency: z.string().trim().length(3),
  cancellationReason: text(500),
});

export async function memberName(companyId: string, userId?: string | null) {
  if (!userId) return null;
  const member = await prisma.user.findFirst({
    where: {
      id: userId, isActive: true,
      OR: [{ staffProfile: { is: { companyId, employmentStatus: "ACTIVE" } } }, { companyId, role: "ADMIN" }, { Company: { some: { id: companyId } } }],
    },
    select: { name: true, email: true },
  });
  if (!member) throw new TravelError("That person does not work here.", 404);
  return member.name || member.email || "Team member";
}

export const actorOf = (context: HandlerContext) => ({ id: context.user?.id || "admin", name: context.user?.name || context.user?.email || "Staff" });

export function answerError(error: unknown, where: string) {
  if (error instanceof TravelError) return formatResponse(false, null, error.message, error.status);
  console.error(where, error);
  return formatResponse(false, null, "Something went wrong. Please try again.", 500);
}

export async function namesOf(ids: Array<string | null | undefined>) {
  const list = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (list.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, name: true, email: true } });
  return new Map(users.map((u) => [u.id, u.name || u.email || "Team member"]));
}

/** Bookings read with BOOKING_FOR_STAFF, ready for the screens. */
export async function bookingViews(rows: any[]): Promise<StaffBooking[]> {
  const [full, names] = await Promise.all([withAccounts(rows), namesOf(rows.map((b) => b.assignedToId))]);
  return full.map((b) => bookingView(b, names));
}

function bookingView(b: any, names: Map<string, string>) {
  const account = b.account;
  return {
    id: b.id,
    bookingRef: referenceOf(b),
    title: b.title || b.tourPackage?.name || "Travel booking",
    description: b.description || "",
    bookingType: b.bookingType,
    startDate: b.startDate ? dayOf(b.startDate) : "",
    endDate: b.endDate ? dayOf(b.endDate) : "",
    status: b.status,
    notes: b.notes || "",
    clientId: b.clientId || null,
    customerName: b.contactName || account?.name || "Guest",
    customerEmail: b.contactEmail || account?.email || "",
    customerPhone: b.contactPhone || account?.phone || "",
    tourPackageId: b.tourPackageId || null,
    tourPackageName: b.tourPackage?.name || "",
    departureId: b.departureId || null,
    departure: b.departure || null,
    destinationId: b.destinationId || null,
    destinationName: b.destination?.name || "",
    adultsCount: b.adultsCount ?? 1,
    childrenCount: b.childrenCount ?? 0,
    travelers: Array.isArray(b.travelers) ? b.travelers : [],
    specialRequests: b.specialRequests || "",
    currency: b.currency || "KES",
    totalPrice: b.totalPrice ?? 0,
    discountAmount: b.discountAmount ?? 0,
    depositAmount: b.depositAmount ?? 0,
    ...moneyOf(b),
    refundPending: refundToSettle(b),
    paymentMethod: b.paymentMethod || null,
    payments: entriesOf(b),
    awaitingPayment: b.status === "PENDING" && Boolean(b.holdExpiresAt),
    cancellationReason: b.cancellationReason || null,
    assignedToId: b.assignedToId || null,
    assignedToName: b.assignedToId ? names.get(b.assignedToId) || "Former team member" : null,
    updates: updatesOf(b).map(({ event, message, status, channel, at, error }) => ({ event, message, status, channel, at, error })),
    conversation: conversationOf(b),
    auditLog: Array.isArray(b.auditLog) ? b.auditLog : [],
    createdAt: b.createdAt,
  };
}
export type StaffBooking = ReturnType<typeof bookingView>;
