import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { ownBookings } from "@/lib/travel/customerAccess";
import { notifyTravelTeam } from "@/lib/travel/travelNotifications";

const reviewSchema = z.object({
  tourPackageId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().optional().nullable(),
  body: z.string().min(5, "Review must be at least 5 characters"),
});

// GET /api/site/[slug]/travel/reviews?tourPackageId=...
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const { searchParams } = new URL(request.url);
    const tourPackageId = searchParams.get("tourPackageId");

    if (!tourPackageId) {
      return NextResponse.json({ success: false, message: "tourPackageId is required" }, { status: 400 });
    }

    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const reviews = await prisma.tourReview.findMany({
      take: 200,
      where: { companyId: company.id, tourPackageId, status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      select: { id: true, authorName: true, rating: true, title: true, body: true, createdAt: true },
    });

    const total = reviews.length;
    const averageRating =
      total > 0 ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1)) : 0;

    return NextResponse.json({
      success: true,
      data: { reviews, averageRating, total },
    });
  } catch (error: any) {
    console.error("Error fetching travel reviews:", error);
    return NextResponse.json({ success: false, message: "Failed to fetch reviews" }, { status: 500 });
  }
}

// POST /api/site/[slug]/travel/reviews
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Sign in to leave a verified review" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const { slug } = await params;

    const body = await request.json().catch(() => null);
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.errors[0]?.message || "Invalid review payload" },
        { status: 400 },
      );
    }

    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    // Someone who travelled twice may review twice, once for each trip.
    const reviewed = await prisma.tourReview.findMany({ where: { companyId: company.id, tourPackageId: parsed.data.tourPackageId, userId }, select: { bookingId: true } });
    // Verify user has a COMPLETED booking for this tourPackageId
    const completedBooking = await prisma.booking.findFirst({
      where: {
        companyId: company.id,
        tourPackageId: parsed.data.tourPackageId,
        status: "COMPLETED",
        ...(await ownBookings(userId)),
        ...(reviewed.length ? { id: { notIn: reviewed.map((r) => r.bookingId) } } : {}),
      },
      orderBy: { startDate: "desc" },
      select: { id: true },
    });

    if (!completedBooking) {
      return NextResponse.json(
        {
          success: false,
          message: reviewed.length ? "You have already reviewed this trip." : "Only travellers who completed this trip can review it. Sign in with the account you booked with.",
        },
        { status: 403 },
      );
    }

    const review = await prisma.tourReview.create({
      data: {
        companyId: company.id,
        tourPackageId: parsed.data.tourPackageId,
        bookingId: completedBooking.id,
        userId,
        authorName: session.user.name || "Verified Traveler",
        rating: parsed.data.rating,
        title: parsed.data.title || null,
        body: parsed.data.body,
        status: "PUBLISHED",
      },
    });

    void notifyTravelTeam({
      companyId: company.id, bookingId: completedBooking.id, eventType: "CUSTOMER_MESSAGE", severity: review.rating <= 2 ? "WARNING" : "INFO",
      title: `New ${review.rating}-star review`, message: `${review.authorName}: ${review.body}`, key: `travel-review-${review.id}`,
    });
    const { id, authorName, rating, title, body: text, createdAt } = review;
    return NextResponse.json({ success: true, data: { id, authorName, rating, title, body: text, createdAt }, message: "Your review is published" }, { status: 201 });
  } catch (error: any) {
    console.error("Error submitting travel review:", error);
    return NextResponse.json({ success: false, message: "Failed to submit review" }, { status: 500 });
  }
}
