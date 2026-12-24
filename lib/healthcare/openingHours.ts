/**
 * lib/healthcare/openingHours.ts
 *
 * Reads Company.openingHours for the booking engine and the website, so patients are never offered a
 * time the page says is closed. Safe to import in the browser.
 */
export const WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type DayKey = (typeof WEEK)[number];
export const DAY_NAMES: Record<DayKey, string> = {
  sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday",
};

export type DayHours = { open: string; close: string } | "closed" | null;

function toTime(value: unknown): string | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*$/i.exec(String(value ?? ""));
  if (!m) return null;
  let hour = Number(m[1]);
  if (m[3]) hour = (hour % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0);
  const minute = Number(m[2] || 0);
  return hour > 23 || minute > 59 ? null : `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function parseDay(value: unknown): DayHours {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    if (!value.trim() || /closed/i.test(value)) return "closed";
    const [from, to] = value.split(/\s*(?:-|–|to)\s*/i);
    const open = toTime(from);
    const close = toTime(to);
    return open && close && open < close ? { open, close } : null;
  }
  const day = value as Record<string, unknown>;
  if (day.closed === true || day.isOpen === false) return "closed";
  const open = toTime(day.open);
  const close = toTime(day.close);
  return open && close && open < close ? { open, close } : null;
}

/** Hours for each weekday. Null means nothing usable is saved for that day. */
export function readOpeningHours(raw: unknown): Record<DayKey, DayHours> {
  let source: any = raw;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source);
    } catch {
      source = null;
    }
  }
  const out = {} as Record<DayKey, DayHours>;
  for (const key of WEEK) {
    const found = source && typeof source === "object" && !Array.isArray(source)
      ? Object.entries(source).find(([k]) => k.toLowerCase().slice(0, 3) === key)
      : undefined;
    out[key] = found ? parseDay(found[1]) : null;
  }
  return out;
}

export const hasOpeningHours = (hours: Record<DayKey, DayHours>) => WEEK.some((d) => hours[d] !== null);
