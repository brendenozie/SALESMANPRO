/**
 * lib/services/returnVisit.ts
 *
 * When clean clothes go back to the customer. It is a time agreed with them, kept on the booking as
 * `propertyDetails.returnVisit`, and it becomes the garment ticket's ready-by time. It does not take a
 * place in the diary: only the collection or drop-off does.
 */
import { appointmentInstant, type ServiceBookingPolicies } from "./bookingPolicies";

export interface ReturnVisit {
  /** DELIVER: the business brings the clothes back. PICK_UP: the customer comes for them. */
  method: "DELIVER" | "PICK_UP";
  date: string;
  startTime: string;
  /** The same moment as an exact time, for the ready-by date. */
  at: string;
}

const DAY = 86_400_000;
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);
const isOpen = (date: string, p: ServiceBookingPolicies) =>
  !p.closedDates.includes(date) && !p.closedDays.includes(new Date(`${date}T00:00:00.000Z`).getUTCDay());

/** Whole days until the slowest item is ready. Work of a few hours is ready the next day. */
export const daysToReady = (minutes: number) => Math.max(1, Math.ceil(minutes / 1440));

/** The first open day the clothes can be ready. */
export function earliestReturn(date: string, days: number, p: ServiceBookingPolicies): string {
  let day = addDays(date, days);
  for (let i = 0; i < 400 && !isOpen(day, p); i++) day = addDays(day, 1);
  return day;
}

const at = (date: string, startTime: string, p: ServiceBookingPolicies) => appointmentInstant(new Date(`${date}T00:00:00.000Z`), startTime, p).toISOString();

/** Why this return time cannot be agreed, or null when it can. */
export function returnProblem(date: unknown, startTime: unknown, earliest: string, p: ServiceBookingPolicies): string | null {
  const [d, t] = [String(date || ""), String(startTime || "")];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00.000Z`)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return "Please choose a day and time to get your clothes back.";
  if (d < earliest) return `Your clothes will not be ready before ${earliest}. Please choose a later day.`;
  if (d > addDays(earliest, 60)) return "Please choose a return day within two months.";
  if (!isOpen(d, p)) return "We are closed on that day. Please choose another day to get your clothes back.";
  if (t < p.openTime || t >= p.closeTime) return `Please choose a return time between ${p.openTime} and ${p.closeTime}.`;
  return null;
}

export const makeReturn = (method: ReturnVisit["method"], date: string, startTime: string, p: ServiceBookingPolicies): ReturnVisit => ({ method, date, startTime, at: at(date, startTime, p) });

/** When the collection moves, the return moves by as many days, on to a day the business is open. */
export function shiftReturn(visit: ReturnVisit, from: string, to: string, p: ServiceBookingPolicies): ReturnVisit {
  const days = Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY);
  return days ? makeReturn(visit.method, earliestReturn(addDays(visit.date, days), 0, p), visit.startTime, p) : visit;
}

export function readReturn(propertyDetails: unknown): ReturnVisit | null {
  const v = (propertyDetails as any)?.returnVisit;
  return v?.date && v?.startTime ? v : null;
}
