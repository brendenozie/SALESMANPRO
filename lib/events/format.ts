/** Shared by pages and messages, so an event shows the same time everywhere, whatever the server's clock. */
export const EVENT_TIME_ZONE = process.env.NEXT_PUBLIC_EVENT_TIME_ZONE || "Africa/Nairobi";

const format = (date: Date | string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleString("en-GB", { ...options, timeZone: EVENT_TIME_ZONE });

export const eventDate = (date: Date | string) => format(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const eventClock = (date: Date | string) => format(date, { hour: "2-digit", minute: "2-digit" });
export const eventTime = (date: Date | string) => `${eventDate(date)}, ${eventClock(date)}`;

export function eventPeriod(start: Date | string, end?: Date | string | null) {
  if (!end) return eventTime(start);
  return eventDate(start) === eventDate(end) ? `${eventTime(start)} - ${eventClock(end)}` : `${eventTime(start)} - ${eventTime(end)}`;
}

export const money = (amount: number, currency = "KES") =>
  amount > 0 ? `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "Free";
