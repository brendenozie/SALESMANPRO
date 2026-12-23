/**
 * lib/services/bookingBalance.ts
 *
 * What a booking is worth, what has been received and what is still owed. Every screen and API uses
 * this, so "paid" means the same thing to the customer, the admin and the staff member.
 */
const money = (value: unknown) => Math.round((Number(value) || 0) * 100) / 100;

export interface BookingBalance {
  /** The invoiced amount: the job card's final amount once there is one, otherwise the booking price. */
  total: number;
  paid: number;
  due: number;
  isPaid: boolean;
}

export function getBookingBalance(
  booking: {
    totalAmount?: number | null;
    amountPaid?: number | null;
    paymentStatus?: string | null;
    depositPaid?: boolean | null;
    depositAmount?: number | null;
  },
  jobCard?: { finalAmount?: number | null; stage?: string | null } | null
): BookingBalance {
  const jobTotal = jobCard && jobCard.stage !== "CANCELLED" ? money(jobCard.finalAmount) : 0;
  const bookingTotal = money(booking.totalAmount);
  const total = jobTotal > 0 ? jobTotal : bookingTotal;
  const paid =
    booking.amountPaid != null
      ? money(booking.amountPaid)
      : booking.paymentStatus === "COMPLETED"
        ? bookingTotal
        : booking.depositPaid
          ? money(booking.depositAmount)
          : 0;
  const due = Math.max(0, money(total - paid));
  return { total, paid, due, isPaid: total > 0 && due === 0 };
}
