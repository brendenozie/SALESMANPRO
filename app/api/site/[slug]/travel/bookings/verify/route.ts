import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { bookingIdFrom, failed, findStore, limited, refuse } from "@/lib/travel/customerAccess";
import { checkCardPayment } from "@/lib/travel/payments";
import { BOOKING_FOR_CUSTOMER, presentBooking } from "@/lib/travel/publicTravel";

const schema = z.object({ token: z.string().min(1).max(500), reference: z.string().min(1).max(200) });

// POST /api/site/[slug]/travel/bookings/verify: the customer is back from the card page.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse("The payment link is incomplete");
    const store = await findStore((await params).slug);
    const bookingId = store && bookingIdFrom(store.id, parsed.data.token);
    if (!store || !bookingId) return refuse("Booking not found", 404);
    if ((await checkCardPayment(store.id, parsed.data.reference)) !== bookingId) return refuse("This payment belongs to another booking", 404);
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: BOOKING_FOR_CUSTOMER });
    return NextResponse.json({ success: true, data: presentBooking(store.id, booking) });
  } catch (error) {
    return failed(error, "[TRAVEL_VERIFY]");
  }
}
