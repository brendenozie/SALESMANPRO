/**
 * app/api/user/recently-viewed/route.ts
 *
 * Lightweight, authenticated cross-device synchronization endpoint for Recently Viewed items.
 * GET    - Retrieves user's recently viewed listings across devices.
 * POST   - Records an item view for cross-device persistence.
 * DELETE - Clears recently viewed history for the authenticated user.
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { extractListingId } from "@/lib/ghuba-slug";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const recentlyViewedSchema = z.object({
  listingId: z.string().trim().min(1, "listingId is required"),
});

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const userId = (session?.user as any)?.id;

    if (!userId) {
      return NextResponse.json({ items: [] }, { status: 200 });
    }

    // Query latest 20 view activities for user
    const recentActivities = await prisma.userActivity.findMany({
      where: {
        userId,
        activityType: "PRODUCT_VIEW",
        marketplaceListingId: { not: null },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        marketplaceListingId: true,
        createdAt: true,
        marketplaceListings: {
          select: {
            id: true,
            name: true,
            description: true,
            sellingPrice: true,
            finalPrice: true,
            discount: true,
            images: true,
            category: true,
            subCategoryName: true,
            brand: true,
            make: true,
            model: true,
            bedrooms: true,
            duration: true,
            locationName: true,
            companyId: true,
            status: true,
            isAvailable: true,
            company: {
              select: {
                id: true,
                name: true,
                slug: true,
                logoUrl: true,
                contactPhone: true,
              },
            },
          },
        },
      },
    });

    const seenIds = new Set<string>();
    const items: any[] = [];

    for (const act of recentActivities) {
      const listing = act.marketplaceListings;
      if (!listing || !listing.id || seenIds.has(listing.id)) continue;
      if (listing.status !== "ACTIVE" || listing.isAvailable === false) continue;

      seenIds.add(listing.id);
      items.push({
        ...listing,
        id: listing.id,
        title: listing.name,
        name: listing.name,
        finalPrice: listing.finalPrice || listing.sellingPrice || 0,
        sellingPrice: listing.sellingPrice || 0,
        images: Array.isArray(listing.images) ? listing.images : [],
        viewedAt: act.createdAt,
      });

      if (items.length >= 15) break;
    }

    return NextResponse.json({ items }, { status: 200 });
  } catch (err: any) {
    console.error("[RECENTLY_VIEWED_GET_ERROR]", err);
    return NextResponse.json({ error: "Failed to fetch recently viewed", items: [] }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const userId = (session?.user as any)?.id;

    if (!userId) {
      // Unauthenticated client views are maintained in localStorage
      return NextResponse.json({ success: true, persistedLocally: true }, { status: 200 });
    }

    const parsedBody = await parseJsonBody(request, recentlyViewedSchema);
    if (!parsedBody.success) return parsedBody.response;
    const rawListingId = parsedBody.data.listingId;

    const resolvedId = extractListingId(rawListingId);
    if (!resolvedId || !/^[0-9a-fA-F]{24}$/.test(resolvedId)) {
      return NextResponse.json({ error: "Invalid listingId" }, { status: 400 });
    }

    // Record view asynchronously in UserActivity
    await prisma.userActivity.create({
      data: {
        userId,
        activityType: "PRODUCT_VIEW",
        marketplaceListingId: resolvedId,
        details: {
          clientTimestamp: Date.now(),
        },
      },
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err: any) {
    console.warn("[RECENTLY_VIEWED_POST_ERROR]", err?.message);
    return NextResponse.json({ success: false, error: "Failed to persist view" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const userId = (session?.user as any)?.id;

    if (!userId) {
      return NextResponse.json({ success: true }, { status: 200 });
    }

    await prisma.userActivity.deleteMany({
      where: {
        userId,
        activityType: "PRODUCT_VIEW",
      },
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err: any) {
    console.error("[RECENTLY_VIEWED_DELETE_ERROR]", err);
    return NextResponse.json({ error: "Failed to clear history" }, { status: 500 });
  }
}

