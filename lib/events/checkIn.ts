/**
 * lib/events/checkIn.ts
 *
 * Every way of admitting a ticket holder (scanner, attendee list, manual) follows the same rule.
 */
export function checkInProblem(attendee: {
  checkInStatus?: string | null;
  purchase?: { paymentStatus?: string | null } | null;
}): string | null {
  const payment = attendee.purchase?.paymentStatus;
  if (attendee.checkInStatus === "CANCELLED" || payment === "CANCELLED" || payment === "REFUNDED") {
    return "This ticket has been cancelled or refunded and cannot be checked in.";
  }
  if (payment === "PENDING" || payment === "FAILED") {
    return `Ticket payment is ${payment}. Confirm payment before check-in.`;
  }
  return null;
}
