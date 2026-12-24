/**
 * lib/travel/bookingRules.ts
 *
 * The rules of a travel booking, without a database, so the screens and the server share them.
 */
export const TRAVEL_BOOKING_TYPES = [
  "TOUR_PACKAGE_BOOKING",
  "CUSTOM_TRIP_BOOKING",
  "ACCOMMODATION_BOOKING",
  "FLIGHT_BOOKING",
  "OTHER_TRAVEL_SERVICE",
] as const;
export type TravelBookingType = (typeof TRAVEL_BOOKING_TYPES)[number];

export type TravelStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "NO_SHOW" | "CANCELLED";
const NEXT: Record<TravelStatus, TravelStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "NO_SHOW", "CANCELLED"],
  // Corrections of a wrong click.
  COMPLETED: ["CONFIRMED"],
  NO_SHOW: ["CONFIRMED", "COMPLETED"],
  // Takes the seats again, if there are any left.
  CANCELLED: ["PENDING", "CONFIRMED"],
};
export const mayMove = (from: string, to: string) => from === to || Boolean(NEXT[from as TravelStatus]?.includes(to as TravelStatus));
export const isTravelStatus = (value: unknown): value is TravelStatus => typeof value === "string" && value in NEXT;

export const DEPARTURE_STATUSES = ["OPEN", "FULL", "CLOSED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export type DepartureStatus = (typeof DEPARTURE_STATUSES)[number];

export interface PaymentEntry {
  type: "PAYMENT" | "REFUND";
  /** The gateway's reference, or an id made for a payment or refund that staff recorded. */
  ref: string;
  method: string;
  amount: number;
  status: "PENDING" | "PAID" | "FAILED";
  /** Whose gateway account took the money, and so who passes it on. STAFF: the store received it directly. */
  collectedBy: "PLATFORM" | "STORE" | "STAFF";
  receipt?: string;
  by?: string;
  note?: string;
  reason?: string;
  at: string;
  settledAt?: string;
}
export const entriesOf = (booking: { payments?: unknown }): PaymentEntry[] =>
  Array.isArray(booking.payments) ? (booking.payments as PaymentEntry[]) : [];

export const money = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

type Balances = { status: string; totalPrice?: number | null; amountPaid?: number | null; refundAmount?: number | null };

/** Balance and payment status, always worked out the same way from what was priced, received and returned. */
export function moneyOf(b: Balances) {
  const total = money(b.totalPrice || 0);
  const paid = money(b.amountPaid || 0);
  const refunded = money(b.refundAmount || 0);
  const cancelled = b.status === "CANCELLED";
  return {
    amountPaid: paid,
    refundAmount: refunded,
    // Nobody owes anything for a cancelled trip.
    balanceDue: cancelled ? 0 : money(Math.max(0, total - paid)),
    paymentStatus:
      refunded > 0 ? (refunded >= paid - 0.01 ? "REFUNDED" : "PARTIALLY_REFUNDED")
        : paid > 0 ? (paid >= total - 0.01 ? "PAID" : "PARTIALLY_PAID")
          : "UNPAID",
  };
}

/** Money the store still holds for a cancelled booking. Staff decide how much to return. */
export const refundToSettle = (b: Balances) => (b.status === "CANCELLED" ? Math.max(0, money((b.amountPaid || 0) - (b.refundAmount || 0))) : 0);

export const seatsOf = (b: { adultsCount?: number | null; childrenCount?: number | null }) => Math.max(1, b.adultsCount ?? 1) + Math.max(0, b.childrenCount ?? 0);
/** A cancelled booking holds no seats. */
/** "1 adult, 2 children" */
export const partyText = (adults: number, children: number) =>
  `${adults} ${adults === 1 ? "adult" : "adults"}${children > 0 ? `, ${children} ${children === 1 ? "child" : "children"}` : ""}`;

export const holdsSeats = (status: string) => status !== "CANCELLED";

export const referenceOf = (b: { id: string; bookingRef?: string | null }) => b.bookingRef || `TRV-${b.id.slice(-6).toUpperCase()}`;

/** Travel dates are calendar days, stored as midnight UTC. */
export const dayOf = (value: Date | string) => new Date(value).toISOString().slice(0, 10);
export const formatDay = (value: Date | string) =>
  new Date(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The conversation as the customer sees it: what they were told, and what they wrote. */
export function conversationOf(b: { customerUpdates?: unknown; auditLog?: unknown }) {
  const told = (Array.isArray(b.customerUpdates) ? (b.customerUpdates as any[]) : []).map((u) => ({ from: "STORE" as const, text: String(u.message || ""), at: String(u.at) }));
  const wrote = (Array.isArray(b.auditLog) ? (b.auditLog as any[]) : [])
    .filter((e) => e?.action === "MESSAGE_FROM_CUSTOMER")
    .map((e) => ({ from: "CUSTOMER" as const, text: String(e.note || ""), at: String(e.timestamp) }));
  return [...told, ...wrote].sort((a, b) => a.at.localeCompare(b.at));
}
