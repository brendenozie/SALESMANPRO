import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import prisma from "@/server/db/prismadb";
import { resolveListingEntitlements } from "@/lib/marketplace/listingCapacityService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }

    const userId = auth.user.id;

    // Find company owned by this user or linked via companyId
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          { userId },
          ...(auth.user.companyId ? [{ id: auth.user.companyId }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
        slug: true,
        domain: true,
        category: true,
        variant: true,
        logoUrl: true,
        bannerUrl: true,
        contactEmail: true,
        contactPhone: true,
        description: true,
        address: true,
        storeOrigin: true,
        showOnGhuba: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!company) {
      return NextResponse.json({
        authenticated: true,
        hasStore: false,
        user: {
          id: auth.user.id,
          name: auth.user.name,
          email: auth.user.email,
        },
      });
    }

    // Run authoritative limits check & capacity resolution
    const entitlements = await resolveListingEntitlements(company.id, 0);
    const isGhubaOrigin = company.storeOrigin === "GHUBA" || company.showOnGhuba === true;

    return NextResponse.json({
      authenticated: true,
      hasStore: true,
      store: company,
      user: {
        id: auth.user.id,
        name: auth.user.name,
        email: auth.user.email,
      },
      activeListingCount: entitlements.activeListings,
      limit: entitlements.totalCapacity,
      remainingSlots: entitlements.remainingSlots,
      baseSlots: entitlements.baseSlots,
      purchasedSlots: entitlements.purchasedSlots,
      subscriptionSlots: entitlements.subscriptionSlots,
      usagePercent: entitlements.usagePercent,
      thresholdState: entitlements.thresholdState,
      isGrandfathered: entitlements.isGrandfathered,
      isUnlimited: entitlements.isUnlimited,
      isGhubaOrigin,
      planName: entitlements.planName,
      purchases: entitlements.purchases,
      canPublish: entitlements.canPublish,
    });
  } catch (error) {
    console.error("Error in GET /api/ghuba/seller/status:", error);
    return NextResponse.json(
      { error: "Internal Server Error fetching seller status" },
      { status: 500 }
    );
  }
}
