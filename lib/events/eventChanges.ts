/**
 * lib/events/eventChanges.ts
 *
 * What has to happen around an event when the store saves it: a place to register, clean input for the
 * public page, and word to the people with tickets or duties when the plan changes.
 */
import prisma from "@/server/db/prismadb";
import { clearEventCaches } from "@/lib/events/eventCache";
import { eventTime } from "@/lib/events/format";
import { notifyEventStaff, queueForPaidBuyers, retryTicketUpdates } from "@/lib/events/ticketNotifier";

type SavedEvent = {
  id: string; title: string; companyId: string | null; eventStatus: string; audience: string;
  startDateTime: Date; endDateTime: Date | null; location: string | null; onlineMeetingLink: string | null;
  isRegistrationRequired: boolean; isPaid: boolean; price: number | null; maxCapacity: number | null; updatedAt: Date | null;
};

/** The programme as shown to customers: rows without a title are dropped. */
export function cleanSchedule(raw: unknown): Array<{ time: string; title: string; speaker: string }> | null {
  if (!Array.isArray(raw)) return null;
  const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
  const rows = raw
    .slice(0, 100)
    .map((row: any) => ({ time: text(row?.time, 40), title: text(row?.title, 200), speaker: text(row?.speaker, 200) }))
    .filter((row) => row.title);
  return rows.length > 0 ? rows : null;
}

/**
 * Customers register by taking a ticket. An event that asks for registration or a price but has no
 * ticket types would be a dead end, so it gets one general ticket when it is published.
 */
export async function ensureTicketType(event: SavedEvent) {
  if (event.eventStatus !== "SCHEDULED" || !event.companyId || !event.maxCapacity) return;
  if (!event.isRegistrationRequired && !event.isPaid) return;
  if ((await prisma.eventTicket.count({ where: { eventId: event.id } })) > 0) return;
  const company = await prisma.company.findUnique({ where: { id: event.companyId }, select: { currency: true } });
  const price = event.isPaid ? event.price || 0 : 0;
  await prisma.eventTicket.create({
    data: {
      eventId: event.id,
      companyId: event.companyId,
      name: "General Admission",
      ticketType: price > 0 ? "REGULAR" : "FREE",
      price,
      currency: company?.currency || "KES",
      quantityTotal: event.maxCapacity,
    },
  });
}

/** Call after every event update. Messages go out only for changes that matter to people attending. */
export async function announceEventChange(before: SavedEvent, after: SavedEvent) {
  if (!after.companyId) return;
  const version = after.updatedAt?.getTime() ?? Date.now();
  const cancelled = after.eventStatus === "CANCELLED" && before.eventStatus !== "CANCELLED";
  const time = (d: Date | null) => d?.getTime() ?? null;
  const moved = time(before.startDateTime) !== time(after.startDateTime) || time(before.endDateTime) !== time(after.endDateTime);
  const place = (before.location || "") !== (after.location || "") || (before.onlineMeetingLink || "") !== (after.onlineMeetingLink || "");
  const postponed = after.eventStatus === "POSTPONED" && before.eventStatus !== "POSTPONED";
  if (!cancelled && !postponed && !moved && !place) return;
  if (after.eventStatus === "CANCELLED" && !cancelled) return;

  const base = { companyId: after.companyId, eventType: "EVENT_UPDATED" as const, key: `event-change-${after.id}-${version}` };
  if (cancelled) {
    await queueForPaidBuyers(after.id, "EVENT_CANCELLED");
    await notifyEventStaff(after.id, { ...base, severity: "WARNING", title: `Cancelled: ${after.title}`, message: "This event has been cancelled." });
  } else {
    const details = [
      postponed ? "The event has been postponed. We will confirm the new date." : null,
      place && after.onlineMeetingLink && after.onlineMeetingLink !== before.onlineMeetingLink ? "The joining link has changed. Open your tickets to see it." : null,
    ].filter(Boolean).join(" ");
    await queueForPaidBuyers(after.id, "EVENT_CHANGED", details || null);
    await notifyEventStaff(after.id, {
      ...base,
      title: `Changed: ${after.title}`,
      message: `${postponed ? "Postponed. " : ""}Now ${eventTime(after.startDateTime)}${after.location ? ` at ${after.location}` : ""}.`,
    });
  }
  void retryTicketUpdates(25).catch(() => undefined);
}

/** Runs the follow-up work of a save. A failure here must not undo or hide the save itself. */
export async function afterEventSaved(before: SavedEvent | null, after: SavedEvent) {
  try {
    await ensureTicketType(after);
    if (before) await announceEventChange(before, after);
  } catch (err: any) {
    console.error("[EVENT_FOLLOW_UP_ERROR]", after.id, err?.message || err);
  }
  await clearEventCaches(after.companyId, after.id);
}
