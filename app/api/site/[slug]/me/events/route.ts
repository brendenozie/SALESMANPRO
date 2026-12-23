/**
 * app/api/site/[slug]/me/events/route.ts
 * 
 * GET /api/site/[slug]/me/events
 * Returns the signed-in customer's tickets from this store.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isEmailVerifiedForAccess } from "@/lib/auth/authorization";
import { ticketQr } from "@/lib/events/ticketOrder";
import { ticketToken } from "@/lib/events/ticketNotifier";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json(
        { error: "Unauthenticated" },
        { status: 401 }
      );
    }

    const userId = (session.user as any).id;
    const userEmail = session.user.email;

    if (!userId && !userEmail) {
      return NextResponse.json(
        { error: "User identity not found in session" },
        { status: 401 }
      );
    }

    const { slug } = await params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    // Matching by email shows orders made as a guest, so the address must really be theirs.
    const byEmail = userEmail && isEmailVerifiedForAccess((session.user as any).emailVerified);
    const passes = await prisma.eventTicketAttendee.findMany({
      where: {
        event: { companyId: company.id },
        OR: [
          ...(userId ? [{ purchase: { buyerId: userId } }] : []),
          ...(byEmail ? [{ email: userEmail }, { purchase: { buyerEmail: userEmail } }] : []),
        ],
      },
      include: { event: true, ticket: true, purchase: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const items = await Promise.all(
      passes.map(async (pass) => {
        const { event, purchase } = pass;
        const paid = purchase.paymentStatus === "PAID";
        const isBuyer = (userId && purchase.buyerId === userId) || (byEmail && purchase.buyerEmail.toLowerCase() === userEmail.toLowerCase());
        return {
          id: pass.id,
          eventId: pass.eventId,
          title: event.title,
          description: event.description,
          startDate: event.startDateTime.toISOString(),
          endDate: event.endDateTime?.toISOString(),
          location: event.location || (event.onlineMeetingLink ? "Online" : "Venue to be announced"),
          eventStatus: event.eventStatus,
          onlineMeetingLink: paid ? event.onlineMeetingLink : null,
          imageUrl: event.imageUrl,
          category: pass.ticket.name,
          ticketName: pass.ticket.name,
          ticketPrice: pass.ticket.price,
          currency: purchase.currency,
          attendeeName: pass.fullName,
          attendeeEmail: pass.email,
          checkInStatus: pass.checkInStatus,
          checkedInAt: pass.checkedInAt?.toISOString() || null,
          // A code is only worth showing once it would be let in.
          ticketCode: paid ? pass.ticketCode : null,
          qrCodeUrl: paid ? pass.qrCodeUrl || (await ticketQr(pass.ticketCode)) : null,
          paymentStatus: purchase.paymentStatus,
          refundRequestedAt: purchase.refundRequestedAt?.toISOString() || null,
          checkoutReference: purchase.checkoutReference,
          // The buyer can open the whole order, see its payment and ask for a refund.
          orderToken: isBuyer && purchase.checkoutReference ? ticketToken(company.id, purchase.checkoutReference, event.startDateTime) : null,
          isPurchasedTicket: true,
        };
      }),
    );

    return NextResponse.json({ items, total: items.length });
  } catch (error) {
    console.error("Error fetching user tickets:", error);
    return NextResponse.json(
      { error: "Internal server error fetching tickets" },
      { status: 500 }
    );
  }
}
