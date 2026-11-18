import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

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
    const userEmail = session.user.email;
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

    // Verify user has a COMPLETED booking for this tourPackageId
    const completedBooking = await prisma.booking.findFirst({
      where: {
        companyId: company.id,
        tourPackageId: parsed.data.tourPackageId,
        status: "COMPLETED",
        OR: [
          { consumerId: userId },
          { client: { is: { userId } } },
          ...(userEmail ? [{ contactEmail: userEmail }] : []),
        ],
      },
      select: { id: true },
    });

    if (!completedBooking) {
      return NextResponse.json(
        {
          success: false,
          message: "Only travelers with a completed booking for this tour can submit a verified review.",
        },
        { status: 403 },
      );
    }

    const existingReview = await prisma.tourReview.findUnique({
      where: { bookingId: completedBooking.id },
      select: { id: true },
    });
    if (existingReview) {
      return NextResponse.json(
        { success: false, message: "You have already reviewed this completed booking." },
        { status: 409 },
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

    return NextResponse.json({ success: true, data: review, message: "Verified review published!" }, { status: 201 });
  } catch (error: any) {
    console.error("Error submitting travel review:", error);
    return NextResponse.json({ success: false, message: "Failed to submit review" }, { status: 500 });
  }
}
