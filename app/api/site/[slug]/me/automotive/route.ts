/**
 * app/api/site/[slug]/me/automotive/route.ts
 *
 * GET /api/site/[slug]/me/automotive
 * Returns the authenticated customer's automotive activity (enquiries, test drives,
 * quotations, orders, service bookings) for the dealership, plus seller listings.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { getUserAutomotive } from "@/lib/db";
import { mapToAutomotiveDTO, AutomotiveListDTO } from "@/types/dto";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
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
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const userEmail = (session.user as any).email || undefined;
    if (!userId) {
      return NextResponse.json({ error: "User ID not found in session" }, { status: 401 });
    }

    const { slug } = await params;
    const { searchParams } = new URL(request.url);


    const filters = {
      status: searchParams.get("status") || undefined,
      make: searchParams.get("make") || undefined,
      model: searchParams.get("model") || undefined,
      year: searchParams.get("year") ? parseInt(searchParams.get("year")!, 10) : undefined,
      limit: clampLimit(searchParams.get("limit"), 20, 100),
      cursor: searchParams.get("cursor") || undefined,
      sort: (searchParams.get("sort") || "desc") as "asc" | "desc",
    };

    const company = await findCompanyCached(slug, "lean");
    const listings = await getUserAutomotive(userId, slug, filters);

    const listingDTOs = listings.map(mapToAutomotiveDTO);

      let inquiries: any[] = [];
      let showings: any[] = [];
      let quotations: any[] = [];
      let orders: any[] = [];
      let serviceBookings: any[] = [];

      if(company?.id) {
        const consumer = await prisma.consumer
          .findFirst({
            where: {
              companyId: company.id,
              OR: [
                { userId },
                ...(userEmail ? [{ email: userEmail }] : []),
              ],
            },
            select: { id: true },
          })
          .catch(() => null);

        const consumerId = consumer?.id;

        [inquiries, showings, quotations, orders, serviceBookings] = await Promise.all([
          prisma.inquiry
            .findMany({
              where: {
                companyId: company.id,
                OR: [
                  ...(consumerId ? [{ consumerId }] : []),
                  ...(userEmail ? [{ clientEmail: userEmail }] : []),
                ],
              },
              orderBy: { receivedAt: "desc" },
              take: 25,
            })
            .catch(() => []),
          prisma.showing
            .findMany({
              where: {
                companyId: company.id,
                ...(consumerId ? { consumerId } : { clientId: userId }),
              },
              orderBy: { dateTime: "desc" },
              take: 25,
            })
            .catch(() => []),
          prisma.quotation
            .findMany({
              where: {
                companyId: company.id,
                OR: [
                  ...(consumerId ? [{ consumerId }] : []),
                  ...(userEmail ? [{ customerEmail: userEmail }] : []),
                ],
              },
              orderBy: { issueDate: "desc" },
              take: 25,
              select: {
                id: true,
                quotationNumber: true,
                totalAmount: true,
                currency: true,
                status: true,
                issueDate: true,
                expiryDate: true,
              },
            })
            .catch(() => []),
          prisma.customerOrder
            .findMany({
              where: {
                companyId: company.id,
                ...(consumerId ? { consumerId } : { userId }),
              },
              orderBy: { createdAt: "desc" },
              take: 25,
              select: {
                id: true,
                orderNumber: true,
                totalFinalPrice: true,
                status: true,
                paymentStatus: true,
                createdAt: true,
              },
            })
            .catch(() => []),
          prisma.serviceBooking
            .findMany({
              where: {
                companyId: company.id,
                OR: [
                  ...(consumerId ? [{ consumerId }] : []),
                  ...(userEmail ? [{ customerEmail: userEmail }] : []),
                ],
              },
              orderBy: { bookingDate: "desc" },
              take: 25,
              select: {
                id: true,
                bookingReference: true,
                bookingDate: true,
                startTime: true,
                status: true,
                vertical: true,
                notes: true,
              },
            })
            .catch(() => []),
        ]);
      }

    const response: AutomotiveListDTO & {
      inquiries: any[];
      showings: any[];
      quotations: any[];
      orders: any[];
      serviceBookings: any[];
    } = {
      items: listingDTOs,
      nextCursor: listings.length === filters.limit ? listings[listings.length - 1]?.id || null : null,
        total: listingDTOs.length,
          inquiries,
          showings,
          quotations,
          orders,
          serviceBookings,
    };

  return NextResponse.json(response);
} catch (error) {
  console.error("Error fetching user automotive data:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
}
