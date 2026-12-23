/**
 * lib/restaurant/orderPolicies.ts
 *
 * One reading of a restaurant's online ordering rules (Company.restaurantOrderPolicies and
 * Company.openingHours) for the storefront, the checkout API and the settings screen, so a customer
 * is never shown an order the server will refuse.
 */
import { businessNow } from "../services/bookingPolicies";

export type ServiceMode = "DELIVERY" | "TAKEAWAY" | "DINE_IN";
export const ONLINE_SERVICE_MODES: ServiceMode[] = ["DELIVERY", "TAKEAWAY", "DINE_IN"];

export interface DeliveryZone {
  name: string;
  fee: number;
}

export interface RestaurantOrderPolicies {
  /** The owner's switch. Off pauses online ordering straight away. */
  acceptingOrders: boolean;
  /** Refuse orders outside opening hours. Has no effect until opening hours are set. */
  enforceOpeningHours: boolean;
  deliveryEnabled: boolean;
  takeawayEnabled: boolean;
  dineInEnabled: boolean;
  /** Customers may pay the rider or at the restaurant. Off means they pay when they order. */
  payLaterEnabled: boolean;
  /** Smallest food total, before delivery, for a delivery order. 0 = none. */
  minDeliveryOrder: number;
  /** When set, a delivery must go to one of these areas and pays its fee. */
  deliveryZones: DeliveryZone[];
  /** Shown to customers when they order. 0 = not shown. */
  prepMinutes: number;
  timezoneOffsetMinutes: number;
}

export const DEFAULT_ORDER_POLICIES: RestaurantOrderPolicies = {
  acceptingOrders: true,
  enforceOpeningHours: false,
  deliveryEnabled: true,
  takeawayEnabled: true,
  dineInEnabled: true,
  payLaterEnabled: true,
  minDeliveryOrder: 0,
  deliveryZones: [],
  prepMinutes: 0,
  timezoneOffsetMinutes: 180,
};

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

export function normalizeOrderPolicies(raw: unknown): RestaurantOrderPolicies {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const d = DEFAULT_ORDER_POLICIES;
  const seen = new Set<string>();
  const offset = Number(src.timezoneOffsetMinutes ?? d.timezoneOffsetMinutes);
  return {
    acceptingOrders: bool(src.acceptingOrders, d.acceptingOrders),
    enforceOpeningHours: bool(src.enforceOpeningHours, d.enforceOpeningHours),
    deliveryEnabled: bool(src.deliveryEnabled, d.deliveryEnabled),
    takeawayEnabled: bool(src.takeawayEnabled, d.takeawayEnabled),
    dineInEnabled: bool(src.dineInEnabled, d.dineInEnabled),
    payLaterEnabled: bool(src.payLaterEnabled, d.payLaterEnabled),
    minDeliveryOrder: money(src.minDeliveryOrder),
    deliveryZones: (Array.isArray(src.deliveryZones) ? src.deliveryZones : [])
      .map((z: any) => ({ name: String(z?.name ?? "").trim().slice(0, 80), fee: money(z?.fee) }))
      .filter((z: DeliveryZone) => z.name && !seen.has(z.name.toLowerCase()) && seen.add(z.name.toLowerCase()))
      .slice(0, 100),
    prepMinutes: Math.min(600, Math.round(money(src.prepMinutes))),
    timezoneOffsetMinutes: Number.isFinite(offset) ? Math.min(840, Math.max(-720, Math.round(offset))) : d.timezoneOffsetMinutes,
  };
}

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "09:00" as minutes. Null when it is not a time. */
const toMinutes = (v: unknown): number | null => {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(v ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Reads the shape the store form saves: { mon: { open: "09:00", close: "17:00" }, ... }. Null when no hours are set. */
export function readOpeningHours(raw: unknown): Array<{ day: string; open: string; close: string } | null> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const byDay = new Map(Object.entries(raw as Record<string, any>).map(([k, v]) => [k.slice(0, 3).toLowerCase(), v]));
  const week = DAY_KEYS.map((key, i) => {
    const d = byDay.get(key);
    return d && toMinutes(d.open) !== null && toMinutes(d.close) !== null
      ? { day: DAY_NAMES[i], open: String(d.open), close: String(d.close) }
      : null;
  });
  return week.some(Boolean) ? week : null;
}

/** Whether the restaurant is open at a moment. A closing time before opening means it closes after midnight. */
export function isOpenAt(rawHours: unknown, policies: Pick<RestaurantOrderPolicies, "timezoneOffsetMinutes">, at = Date.now()): boolean | null {
  const week = readOpeningHours(rawHours);
  if (!week) return null;
  const now = businessNow(policies, at);
  const today = new Date(`${now.date}T00:00:00Z`).getUTCDay();
  const span = (i: number) => (week[i] ? { open: toMinutes(week[i]!.open)!, close: toMinutes(week[i]!.close)! } : null);
  const t = span(today);
  const y = span((today + 6) % 7);
  if (t && (t.close > t.open ? now.minutes >= t.open && now.minutes < t.close : now.minutes >= t.open)) return true;
  return Boolean(y && y.close <= y.open && now.minutes < y.close);
}

export interface OrderingStatus {
  open: boolean;
  reason: string | null;
  modes: ServiceMode[];
}

/** What a customer may order right now. */
export function getOrderingStatus(company: { restaurantOrderPolicies?: unknown; openingHours?: unknown }, at = Date.now()): OrderingStatus {
  const p = normalizeOrderPolicies(company.restaurantOrderPolicies);
  const modes = ONLINE_SERVICE_MODES.filter((m) => (m === "DELIVERY" ? p.deliveryEnabled : m === "TAKEAWAY" ? p.takeawayEnabled : p.dineInEnabled));
  if (!p.acceptingOrders) return { open: false, reason: "This restaurant is not taking online orders right now.", modes };
  if (modes.length === 0) return { open: false, reason: "This restaurant does not take online orders.", modes };
  if (p.enforceOpeningHours && isOpenAt(company.openingHours, p, at) === false) {
    return { open: false, reason: "This restaurant is closed right now. Please order during opening hours.", modes };
  }
  return { open: true, reason: null, modes };
}

/** A customer order the restaurant cannot take. `status` is the HTTP status to return. */
export class OrderRefusedError extends Error {
  constructor(message: string, readonly status = 409) {
    super(message);
  }
}

export const isRestaurantCompany = (c?: { category?: string | null; variant?: string | null } | null) =>
  /restaurant/i.test(`${c?.category || ""} ${c?.variant || ""}`);
