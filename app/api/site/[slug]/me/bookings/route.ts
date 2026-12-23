/**
 * app/api/site/[slug]/me/bookings/route.ts
 *
 * The signed-in customer's own service bookings with this business.
 */
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getBookingBalance } from "@/lib/services/bookingBalance";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";

export const GET = withApiHandler(
  async (_req: NextRequest, context, routeContext) => {
    const params = await ((routeContext?.params ?? context.params) as Promise<{ slug: string }>);
    const company = await findCompanyCached(params.slug, "lean");
    if (!company) return NextResponse.json({ success: false, error: "Business not found" }, { status: 404 });

    const user = await prisma.user.findUnique({
      where: { id: context.user!.id },
      select: { id: true, email: true, emailVerified: true },
    });
    const consumer = await prisma.consumer.findFirst({ where: { userId: context.user!.id }, select: { id: true } });
    // An address the person has proved is theirs also finds bookings made before signing in.
    const mine = [
      ...(consumer ? [{ consumerId: consumer.id }] : []),
      ...(user?.email && user.emailVerified ? [{ customerEmail: { equals: user.email, mode: "insensitive" as const } }] : []),
    ];
    if (mine.length === 0) return NextResponse.json({ success: true, data: [] });

    const bookings = await prisma.serviceBooking.findMany({
      where: { companyId: company.id, OR: mine },
      orderBy: { bookingDate: "desc" },
      take: 50,
      include: {
        marketplaceListing: { select: { id: true, name: true } },
        assignedStaff: { select: { user: { select: { name: true } } } },
        jobCards: { select: { finalAmount: true, stage: true }, orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    return NextResponse.json({
      success: true,
      data: bookings.map((b: any) => ({
        id: b.id,
        bookingReference: b.bookingReference,
        status: b.status,
        serviceName: b.marketplaceListing?.name || "Service booking",
        serviceId: b.marketplaceListing?.id || null,
        date: new Date(b.bookingDate).toISOString().slice(0, 10),
        startTime: b.startTime,
        endTime: b.endTime,
        staffName: b.assignedStaff?.user?.name || null,
        ...getBookingBalance(b, b.jobCards[0]),
        token: b.bookingReference ? buildSignedTrackingToken(company.id, b.bookingReference) : null,
      })),
    });
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
