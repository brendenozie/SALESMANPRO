import { entriesOf, formatWhen, moneyOf } from "./rules";

export const BOOKING_INCLUDE = {
  client: { select: { user: { select: { name: true, email: true } } } },
  consumer: { select: { user: { select: { name: true, email: true, phone: true } } } },
  educator: { select: { user: { select: { name: true } } } },
  location: { select: { name: true } },
} as const;

const clock = (d: Date | null) => (d ? d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Africa/Nairobi" }) : "N/A");

/** A booking as the gym's own screens show it. */
export function presentBooking(b: any) {
  return {
    id: b.id, title: b.title, description: b.description || "", bookingType: b.bookingType, startTime: b.startTime?.toISOString(), endTime: b.endTime?.toISOString(), when: b.startTime ? formatWhen(b.startTime) : "",
    date: b.startTime ? b.startTime.toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" }) : "N/A", time: `${clock(b.startTime)} - ${clock(b.endTime)}`, status: b.status,
    clientName: b.consumer?.user?.name || b.client?.user?.name || "Unknown Client", clientId: b.consumerId || b.clientId, consumerId: b.consumerId, classScheduleId: b.classScheduleId || null,
    educatorName: b.educator?.user?.name || "N/A", educatorId: b.educatorId || null, locationName: b.location?.name || "N/A", locationId: b.locationId || null, notes: b.notes || "",
    price: b.totalPrice ?? b.price ?? 0, currency: b.currency || "KES", ...moneyOf(b), byCredit: Boolean(b.creditUsed), byMembership: Boolean(b.membershipId), awaitingPayment: Boolean(b.holdExpiresAt && b.status === "PENDING"),
    requested: b.status === "PENDING" && !b.holdExpiresAt, waitlistPosition: b.waitlistPosition ?? null, cancellationReason: b.cancellationReason || null,
    payments: entriesOf(b).map((p) => ({ type: p.type, amount: p.amount, method: p.method, status: p.status, at: p.settledAt || p.at, receipt: p.receipt || null, by: p.by || null })),
  };
}
