import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import prisma from "@/server/db/prismadb";
import { cancelByCustomer, failed, findStore, limited, ownBookings, refuse } from "@/lib/travel/customerAccess";
import { BOOKING_FOR_CUSTOMER, presentBooking } from "@/lib/travel/publicTravel";

// POST /api/site/[slug]/travel/bookings/[bookingId]/cancel: a signed-in customer cancels their own booking.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string; bookingId: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;
    if (!userId) return refuse("Please sign in", 401);
    const { slug, bookingId } = await params;
    if (!isValidObjectId(bookingId)) return refuse("Booking not found", 404);
    const store = await findStore(slug);
    if (!store) return refuse("Store not found", 404);
    const own = await prisma.booking.findFirst({ where: { id: bookingId, companyId: store.id, ...(await ownBookings(userId)) }, select: { id: true } });
    if (!own) return refuse("Booking not found", 404);
    const body = await request.json().catch(() => ({}));
    await cancelByCustomer(store.id, bookingId, body?.reason, { id: userId, name: session?.user?.name || "Customer" });
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: BOOKING_FOR_CUSTOMER });
    return NextResponse.json({ success: true, data: presentBooking(store.id, booking), message: "Booking cancelled" });
  } catch (error) {
    return failed(error, "[TRAVEL_CANCEL]");
  }
}
