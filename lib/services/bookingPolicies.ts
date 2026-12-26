/**
 * lib/services/bookingPolicies.ts
 *
 * One reading of Company.serviceBookingPolicies for the API, the availability engine and the
 * booking writer, so a saved rule means the same thing everywhere.
 */

/** Where a booking can take place. For a dry cleaner, CUSTOMER_LOCATION means collecting from the customer. */
export type ServicePlace = "ON_SITE" | "CUSTOMER_LOCATION" | "REMOTE";
export const SERVICE_PLACES: ServicePlace[] = ["ON_SITE", "CUSTOMER_LOCATION", "REMOTE"];

/** Somewhere the business travels to, and what it charges for it. */
export interface ServiceArea { name: string; fee: number }

export interface ServiceBookingPolicies {
  confirmationMode: "AUTO" | "MANUAL";
  minNoticeMinutes: number;
  minNoticeHours: number;
  slotIntervalMinutes: number;
  defaultBufferMinutes: number;
  openTime: string;
  closeTime: string;
  allowCustomerReschedule: boolean;
  allowCustomerCancel: boolean;
  /** Hours before the appointment after which customers can no longer change it themselves. 0 = no limit. */
  changeCutoffHours: number;
  /** Weekdays the business is closed: 0 = Sunday ... 6 = Saturday. */
  closedDays: number[];
  /** Single closed dates, YYYY-MM-DD. */
  closedDates: string[];
  /** Whether customers may book online and pay at the appointment. */
  allowPayOnSite: boolean;
  /** Share of the price asked for when a deposit is required. */
  depositPercent: number;
  /** Give a booking to the free person with the least work when the customer did not choose one. */
  autoAssignStaff: boolean;
  /** Where customers may ask to be served. Never empty. */
  servicePlaces: ServicePlace[];
  /** Where the business travels to. Empty means anywhere, free. For a dry cleaner the fee covers collection and return. */
  serviceAreas: ServiceArea[];
  /** Orders of this much or more pay no area fee. 0 = the fee always applies. */
  freeAreaFeeOver: number;
  timezoneOffsetMinutes: number;
}

export const DEFAULT_BOOKING_POLICIES: ServiceBookingPolicies = {
  confirmationMode: "AUTO",
  minNoticeMinutes: 60,
  minNoticeHours: 1,
  slotIntervalMinutes: 30,
  defaultBufferMinutes: 0,
  openTime: "09:00",
  closeTime: "18:00",
  allowCustomerReschedule: true,
  allowCustomerCancel: true,
  changeCutoffHours: 0,
  closedDays: [],
  closedDates: [],
  allowPayOnSite: true,
  depositPercent: 50,
  autoAssignStaff: false,
  servicePlaces: SERVICE_PLACES,
  serviceAreas: [],
  freeAreaFeeOver: 0,
  timezoneOffsetMinutes: 180,
};

function num(value: unknown, fallback: number, min: number, max: number): number {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

const time = (value: unknown, fallback: string) =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;

const money = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(1_000_000, Math.round(n * 100) / 100) : 0;
};

function areas(raw: unknown): ServiceArea[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : [])
    .map((a: any) => ({ name: String(a?.name || "").trim().slice(0, 60), fee: money(a?.fee) }))
    .filter((a) => a.name && !seen.has(a.name.toLowerCase()) && seen.add(a.name.toLowerCase()))
    .slice(0, 60);
}

/** The saved area with this name, however the customer's page wrote it. */
export const findServiceArea = (p: Pick<ServiceBookingPolicies, "serviceAreas">, name: unknown) =>
  p.serviceAreas.find((a) => a.name.toLowerCase() === String(name || "").trim().toLowerCase());

const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

export function normalizeBookingPolicies(raw: unknown): ServiceBookingPolicies {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const d = DEFAULT_BOOKING_POLICIES;
  const minNoticeMinutes = num(
    src.minNoticeMinutes ?? (src.minNoticeHours != null ? Number(src.minNoticeHours) * 60 : undefined),
    d.minNoticeMinutes,
    0,
    60 * 24 * 90
  );
  const places = Array.isArray(src.servicePlaces) ? SERVICE_PLACES.filter((p) => src.servicePlaces.includes(p)) : [];
  return {
    confirmationMode: src.confirmationMode === "MANUAL" ? "MANUAL" : "AUTO",
    minNoticeMinutes,
    minNoticeHours: Math.round((minNoticeMinutes / 60) * 100) / 100,
    slotIntervalMinutes: num(src.slotIntervalMinutes, d.slotIntervalMinutes, 5, 240),
    defaultBufferMinutes: num(src.defaultBufferMinutes, d.defaultBufferMinutes, 0, 180),
    openTime: time(src.openTime, d.openTime),
    closeTime: time(src.closeTime, d.closeTime),
    allowCustomerReschedule: bool(src.allowCustomerReschedule, d.allowCustomerReschedule),
    allowCustomerCancel: bool(src.allowCustomerCancel, d.allowCustomerCancel),
    changeCutoffHours: num(src.changeCutoffHours, d.changeCutoffHours, 0, 720),
    closedDays: Array.isArray(src.closedDays)
      ? [...new Set<number>(src.closedDays.map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n <= 6))].sort()
      : [],
    closedDates: Array.isArray(src.closedDates)
      ? [...new Set<string>(src.closedDates.map(String).filter((v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)))].sort().slice(-366)
      : [],
    allowPayOnSite: bool(src.allowPayOnSite, d.allowPayOnSite),
    depositPercent: num(src.depositPercent, d.depositPercent, 1, 100),
    autoAssignStaff: bool(src.autoAssignStaff, d.autoAssignStaff),
    servicePlaces: places.length ? places : [...d.servicePlaces],
    serviceAreas: areas(src.serviceAreas),
    freeAreaFeeOver: money(src.freeAreaFeeOver),
    timezoneOffsetMinutes: num(src.timezoneOffsetMinutes, d.timezoneOffsetMinutes, -720, 840),
  };
}

/** Reads the start of "10:00", "10:00 - 11:00" or "02:00 PM - 04:30 PM" as HH:MM. Null when it is not a time. */
export function toStartTime(value: unknown): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(String(value ?? ""));
  if (!m) return null;
  let hour = Number(m[1]);
  if (m[3]) hour = (hour % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0);
  if (hour > 23 || Number(m[2]) > 59) return null;
  return `${String(hour).padStart(2, "0")}:${m[2]}`;
}

/** Wall-clock "now" for the business, as minutes since the epoch of its local calendar. */
export function businessNow(policies: Pick<ServiceBookingPolicies, "timezoneOffsetMinutes">, at = Date.now()) {
  const local = new Date(at + policies.timezoneOffsetMinutes * 60_000);
  return {
    date: local.toISOString().slice(0, 10),
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    time: local.toISOString().slice(11, 16),
  };
}

/** The real instant an appointment starts. Booking dates are stored as UTC midnight of the local day. */
export function appointmentInstant(
  bookingDate: Date,
  startTime: string,
  policies: Pick<ServiceBookingPolicies, "timezoneOffsetMinutes">
): Date {
  const [h, m] = String(startTime || "00:00").split(":").map(Number);
  const day = Date.UTC(bookingDate.getUTCFullYear(), bookingDate.getUTCMonth(), bookingDate.getUTCDate());
  return new Date(day + ((h || 0) * 60 + (m || 0) - policies.timezoneOffsetMinutes) * 60_000);
}

/** Why the customer may not change this booking themselves, or null when they may. */
export function customerChangeBlock(
  booking: { bookingDate: Date; startTime: string },
  policies: ServiceBookingPolicies,
  now = Date.now()
): string | null {
  const start = appointmentInstant(booking.bookingDate, booking.startTime, policies).getTime();
  if (start <= now) return "This appointment time has already passed. Please contact the business.";
  if (policies.changeCutoffHours > 0 && start - now < policies.changeCutoffHours * 3_600_000) {
    return `Changes close ${policies.changeCutoffHours} hour(s) before the appointment. Please contact the business.`;
  }
  return null;
}
