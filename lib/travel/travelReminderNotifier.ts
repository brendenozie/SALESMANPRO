/**
 * lib/travel/travelReminderNotifier.ts
 *
 * Cron: reminds customers about a balance that is due and about a trip that is about to leave. The messages
 * go through the same queue as every other booking message, so each is said once and retried if it fails.
 */
import prisma from "@/server/db/prismadb";
import { formatDay, moneyOf, TRAVEL_BOOKING_TYPES } from "./bookingRules";
import { inTransaction } from "./bookings";
import { queueTravelUpdate, sendTravelUpdates } from "./travelNotifications";

export interface TravelReminderReport {
  balanceScanned: number;
  balanceSent: number;
  preDepartureScanned: number;
  preDepartureSent: number;
  skippedAlreadySent: number;
  failed: number;
}

const HOUR = 3600_000;
/** Reminders sent before the queue existed are only in the history. */
const saidBefore = (b: any, action: string) => Array.isArray(b.auditLog) && b.auditLog.some((e: any) => e?.action === action);

export async function scanAndSendTravelReminders(now = new Date()): Promise<TravelReminderReport> {
  const report: TravelReminderReport = { balanceScanned: 0, balanceSent: 0, preDepartureScanned: 0, preDepartureSent: 0, skippedAlreadySent: 0, failed: 0 };
  const bookings = await prisma.booking.findMany({
    where: { bookingType: { in: [...TRAVEL_BOOKING_TYPES] }, status: "CONFIRMED", startDate: { gt: now, lte: new Date(now.getTime() + 7 * 24 * HOUR) } },
    include: { tourPackage: { select: { departureLocation: true } }, departure: { select: { cutoffDate: true, guideName: true } } },
    orderBy: { startDate: "asc" },
    take: 500,
  });
  const send = async (booking: { id: string }, event: "BALANCE_REMINDER" | "PRE_DEPARTURE", extra: string) => {
    try {
      // Queued on the latest copy: an older one would bring back messages that have since been sent.
      const queued = await inTransaction(async (tx) => {
        const latest = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
        const data = queueTravelUpdate(latest, event, extra);
        if (Object.keys(data).length === 0 || latest.status !== "CONFIRMED") return false;
        await tx.booking.update({ where: { id: booking.id }, data });
        return true;
      });
      if (!queued) {
        report.skippedAlreadySent++;
        return;
      }
      const { sent, failed } = await sendTravelUpdates(booking.id);
      report.failed += failed;
      if (sent > 0) report[event === "PRE_DEPARTURE" ? "preDepartureSent" : "balanceSent"]++;
    } catch (err: any) {
      report.failed++;
      console.warn("[TRAVEL_REMINDER]", booking.id, err?.message);
    }
  };

  for (const booking of bookings) {
    if (!booking.startDate) continue;
    const hours = (booking.startDate.getTime() - now.getTime()) / HOUR;
    const cutoff = booking.departure?.cutoffDate;
    if (moneyOf(booking).balanceDue > 0) {
      const due = cutoff && cutoff > now ? cutoff : booking.startDate;
      if (hours <= 5 * 24 || (due.getTime() - now.getTime()) / HOUR <= 72) {
        report.balanceScanned++;
        if (saidBefore(booking, "BALANCE_REMINDER_SENT")) report.skippedAlreadySent++;
        else await send(booking, "BALANCE_REMINDER", `Please pay by ${formatDay(due)}. Open the link to pay.`);
      }
    }
    if (hours <= 48) {
      report.preDepartureScanned++;
      const from = booking.tourPackage?.departureLocation;
      const guide = booking.departure?.guideName;
      if (saidBefore(booking, "PRE_DEPARTURE_48H_SENT")) report.skippedAlreadySent++;
      else await send(booking, "PRE_DEPARTURE", [from ? `Departure point: ${from}.` : "", guide ? `Your guide: ${guide}.` : "", "Open the link for your itinerary."].filter(Boolean).join(" "));
    }
  }
  return report;
}
