/**
 * lib/fitness/rules.ts
 *
 * The rules of memberships, classes and sessions, without a database, so screens and server share them.
 */
import { money, type PaymentEntry } from "@/lib/travel/bookingRules";
import { isUnset } from "@/lib/isUnset";

export { entriesOf, money, moneyOf, refundToSettle, type PaymentEntry } from "@/lib/travel/bookingRules";

export const FITNESS_BOOKING_TYPES = ["CLASS", "PERSONAL_TRAINING"] as const;
export type FitnessBookingType = (typeof FITNESS_BOOKING_TYPES)[number];
export const FITNESS_BOOKING = { bookingType: { in: [...FITNESS_BOOKING_TYPES] } };

/** Safe to show to the person who asked. */
export class FitnessError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
export interface Actor {
  id: string;
  name: string;
}
export const SYSTEM: Actor = { id: "system", name: "System" };

export const DAY = 86_400_000;
export const addDays = (from: Date, days: number) => new Date(from.getTime() + days * DAY);
/** How long a class spot is kept while an online payment is awaited. */
export const HOLD_MINUTES = 30;
export const GRACE_DAYS = 3;

/** Bookings that take up a place, or a trainer's time. */
export const HOLDS_PLACE = ["CONFIRMED", "PENDING", "ATTENDED", "COMPLETED", "NO_SHOW"] as const;
export const OPEN_BOOKING = ["CONFIRMED", "PENDING", "WAITLISTED"] as const;

type Period = { status: string; endDate: Date | string; gracePeriodEndsAt?: Date | string | null };
/** A membership that opens doors today. One due for renewal keeps working through its grace period. */
export function isCurrent(m: Period, now = new Date()) {
  if (m.status !== "ACTIVE") return false;
  return new Date(m.endDate) >= now || Boolean(m.gracePeriodEndsAt && new Date(m.gracePeriodEndsAt) >= now);
}
/** The same rule as a query. */
export const currentWhere = (now = new Date()) => ({
  status: "ACTIVE" as const,
  AND: [{ OR: [{ endDate: { gte: now } }, { gracePeriodEndsAt: { gte: now } }] }],
});
export const pastWhere = (now = new Date()) => ({
  status: "ACTIVE" as const,
  endDate: { lt: now },
  AND: [{ OR: [...isUnset("gracePeriodEndsAt").OR, { gracePeriodEndsAt: { lt: now } }] }],
});

/** What a member sees. The stored status can lag behind the date until the next cron run. */
export function membershipLabel(m: Period) {
  if (m.status === "ACTIVE") return isCurrent(m) ? (new Date(m.endDate) < new Date() ? "RENEWAL_DUE" : "ACTIVE") : "EXPIRED";
  return m.status;
}

export const historyOf = (record: { history?: unknown; auditLog?: unknown }): any[] => {
  const list = record.history ?? record.auditLog;
  return Array.isArray(list) ? list : [];
};
export const historyEntry = (actor: Actor, action: string, note?: string) => ({
  timestamp: new Date().toISOString(), actorId: actor.id, actorName: actor.name, action, ...(note ? { note } : {}),
});

export const formatMoney = (currency: string | null | undefined, amount: number) => `${currency || "KES"} ${money(amount).toLocaleString("en-US")}`;
const ZONE = "Africa/Nairobi";
export const formatWhen = (when: Date | string) =>
  new Date(when).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ZONE });
export const formatDay = (when: Date | string) =>
  new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: ZONE });

/** Money received less money returned, from the entries themselves. */
export function receivedIn(entries: PaymentEntry[], from: Date, to: Date) {
  let total = 0;
  for (const e of entries) {
    const at = new Date(e.settledAt || e.at);
    if (at < from || at > to || e.status !== "PAID") continue;
    total += e.type === "REFUND" ? -e.amount : e.amount;
  }
  return money(total);
}
