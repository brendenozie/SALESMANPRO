/**
 * lib/events/checkIn.ts
 *
 * Every way of admitting a ticket holder (scanner, attendee list, manual) follows the same rule.
 */
import prisma from "@/server/db/prismadb";

export function checkInProblem(attendee: {
  checkInStatus?: string | null;
  purchase?: { paymentStatus?: string | null } | null;
  event?: { eventStatus?: string | null } | null;
}): string | null {
  const payment = attendee.purchase?.paymentStatus;
  if (attendee.checkInStatus === "CANCELLED" || payment === "CANCELLED" || payment === "REFUNDED") {
    return "This ticket has been cancelled or refunded and cannot be checked in.";
  }
  if (payment === "PENDING" || payment === "FAILED") {
    return `Ticket payment is ${payment}. Confirm payment before check-in.`;
  }
  if (attendee.event?.eventStatus === "CANCELLED") return "This event has been cancelled.";
  return null;
}

export type CheckInResult =
  | { ok: true; attendee: { id: string; fullName: string; checkInStatus: string; checkedInAt: Date | null; checkedInBy: string | null } }
  | { ok: false; status: number; message: string };

const RESULT = { id: true, fullName: true, checkInStatus: true, checkedInAt: true, checkedInBy: true } as const;

/**
 * Admits a ticket holder, or takes it back. The change only happens from the opposite state, so two
 * people working the gate can never both admit the same ticket.
 */
export async function setCheckIn(input: {
  attendeeId: string;
  companyId: string;
  checkIn: boolean;
  operator: string;
}): Promise<CheckInResult> {
  const attendee = await prisma.eventTicketAttendee.findFirst({
    where: { id: input.attendeeId, event: { companyId: input.companyId } },
    select: { ...RESULT, purchase: { select: { paymentStatus: true } }, event: { select: { eventStatus: true } } },
  });
  if (!attendee) return { ok: false, status: 404, message: "Attendee not found in your store" };

  if (input.checkIn) {
    const problem = checkInProblem(attendee);
    if (problem) return { ok: false, status: 400, message: problem };
  }

  const changed = await prisma.eventTicketAttendee.updateMany({
    where: { id: attendee.id, checkInStatus: input.checkIn ? "PENDING" : "CHECKED_IN" },
    data: input.checkIn
      ? { checkInStatus: "CHECKED_IN", checkedInAt: new Date(), checkedInBy: input.operator }
      : { checkInStatus: "PENDING", checkedInAt: null, checkedInBy: null },
  });
  const current = await prisma.eventTicketAttendee.findUniqueOrThrow({ where: { id: attendee.id }, select: RESULT });
  if (changed.count === 0 && input.checkIn) {
    const at = current.checkedInAt ? ` at ${current.checkedInAt.toISOString()}` : "";
    return { ok: false, status: 409, message: `Already checked in${at} by ${current.checkedInBy || "staff"}.` };
  }
  return { ok: true, attendee: current };
}

/** The attendee lists' PATCH: admits, takes back, or voids one ticket. */
export async function setAttendeeStatus(input: {
  attendeeId: string;
  companyId: string;
  status: "PENDING" | "CHECKED_IN" | "CANCELLED";
  operator: string;
  mayManage: boolean;
}): Promise<CheckInResult> {
  if (input.status !== "CHECKED_IN" && !input.mayManage) {
    return { ok: false, status: 403, message: "Undoing a check-in or voiding a ticket needs a manager." };
  }
  if (input.status !== "CANCELLED") return setCheckIn({ ...input, checkIn: input.status === "CHECKED_IN" });
  const voided = await prisma.eventTicketAttendee.updateMany({
    where: { id: input.attendeeId, event: { companyId: input.companyId } },
    data: { checkInStatus: "CANCELLED" },
  });
  if (voided.count === 0) return { ok: false, status: 404, message: "Attendee not found in your store" };
  return { ok: true, attendee: await prisma.eventTicketAttendee.findUniqueOrThrow({ where: { id: input.attendeeId }, select: RESULT }) };
}

export const operatorName = (user?: { name?: string | null; email?: string | null } | null) => user?.name || user?.email || "Staff";
