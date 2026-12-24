import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { clampLimit } from "@/lib/api/pagination";
import { isTravelStatus } from "@/lib/travel/bookingRules";
import { failed, findStore, limited, ownBookings, refuse } from "@/lib/travel/customerAccess";
import { BOOKING_FOR_CUSTOMER, presentBooking } from "@/lib/travel/publicTravel";

// GET /api/site/[slug]/me/travel: the signed-in customer's own trips with this business.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;
    if (!userId) return refuse("Please sign in", 401);
    const store = await findStore((await params).slug);
    if (!store) return refuse("Store not found", 404);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"), 20, 100);
    const bookings = await prisma.booking.findMany({
      where: { companyId: store.id, ...(await ownBookings(userId)), ...(isTravelStatus(status) ? { status } : {}) },
      include: BOOKING_FOR_CUSTOMER,
      orderBy: { createdAt: searchParams.get("sort") === "asc" ? "asc" : "desc" },
      take: limit,
      ...(cursor && /^[0-9a-f]{24}$/i.test(cursor) ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    const items = bookings.map((b) => presentBooking(store.id, b));
    return NextResponse.json({ items, nextCursor: bookings.length === limit ? bookings[bookings.length - 1].id : null, total: items.length });
  } catch (error) {
    return failed(error, "[MY_TRAVEL]");
  }
}
