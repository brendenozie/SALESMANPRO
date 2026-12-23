/**
 * lib/services/bookingMessages.ts
 *
 * The conversation between a customer and the business about one booking. It is stored on the booking,
 * so it is always tied to the right customer, booking and business.
 */
import { randomBytes } from "crypto";
import prisma from "../../server/db/prismadb";
import { NotificationService } from "../notifications/notificationService";
import { notifyAssignedStaff, queueUpdate, sendCustomerUpdates } from "./bookingNotifier";
import { BookingInputError } from "./serviceLifecycle";

export interface BookingMessage {
  id: string;
  from: "CUSTOMER" | "BUSINESS";
  name: string;
  text: string;
  at: string;
}

export async function addBookingMessage(input: {
  bookingId: string;
  companyId: string;
  from: BookingMessage["from"];
  name: string;
  text: unknown;
}): Promise<BookingMessage[]> {
  const text = String(input.text ?? "").trim();
  if (!text) throw new BookingInputError("Please write a message.");
  if (text.length > 1000) throw new BookingInputError("Please keep messages under 1000 characters.");
  const message: BookingMessage = {
    id: randomBytes(8).toString("hex"),
    from: input.from,
    name: input.name.slice(0, 80),
    text,
    at: new Date().toISOString(),
  };

  for (let attempt = 0; attempt < 6; attempt++) {
    const booking = await prisma.serviceBooking.findFirst({
      where: { id: input.bookingId, companyId: input.companyId },
      include: { company: { select: { name: true } }, marketplaceListing: { select: { name: true } } },
    });
    if (!booking) throw new BookingInputError("Booking not found", 404);
    const messages = [...((booking.messages as any[]) || []), message].slice(-200);
    // Only written if nobody else changed the booking since it was read.
    const saved = await prisma.serviceBooking.updateMany({
      where: { id: booking.id, updatedAt: booking.updatedAt },
      data: {
        messages: messages as any,
        ...(input.from === "BUSINESS" ? queueUpdate(booking, "MESSAGE", booking.company?.name || "", `"${text}"`) : {}),
      },
    });
    if (saved.count === 0) continue;

    if (input.from === "BUSINESS") {
      sendCustomerUpdates(booking.id).catch(() => {});
    } else {
      const title = `Message from ${booking.customerName} (${booking.bookingReference || "booking"})`;
      NotificationService.publishEvent({
        companyId: booking.companyId,
        eventType: "ORDER_UPDATED",
        scope: "STORE",
        severity: "INFO",
        title,
        message: text.slice(0, 200),
        resourceType: "message",
        resourceId: booking.id,
        actionUrl: `/admin/appointments?bookingId=${booking.id}`,
        recipientPolicy: { type: "COMPANY_ADMINS" },
        idempotencyKey: `booking-message-${message.id}`,
      } as any).catch(() => {});
      notifyAssignedStaff(booking, title, text.slice(0, 200), `message-${message.id}`).catch(() => {});
    }
    return messages as BookingMessage[];
  }
  throw new BookingInputError("The booking is being updated. Please try again.", 409);
}
