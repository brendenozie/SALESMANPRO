import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { calculateDistance } from "@/lib/geofencing";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// GET /api/admin/deliveries/nearby-riders?companyId=xxx&radiusKm=25
export async function GET(req: NextRequest) {
  try {
    const session = await getAuthSession();
    if (!session?.user) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const radiusKm = Number(searchParams.get("radiusKm") || 25);
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");

    if (!companyId) {
      return json({ success: false, message: "companyId required" }, 400);
    }

    // 1. Resolve store reference coordinates
    let storeLat = latParam ? Number(latParam) : null;
    let storeLng = lngParam ? Number(lngParam) : null;

    if (storeLat === null || storeLng === null) {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { geoLocation: true, address: true },
      });

      const geo = company?.geoLocation as any;
      if (geo && typeof geo.lat === "number" && typeof geo.lng === "number") {
        storeLat = geo.lat;
        storeLng = geo.lng;
      } else {
        // Fallback reference (Nairobi CBD coordinates default)
        storeLat = -1.286389;
        storeLng = 36.817223;
      }
    }

    // 2. Fetch approved online Ghuba riders active recently
    const freshnessCutoff = new Date(Date.now() - 30 * 60 * 1000); // 30 min window

    const riders = await prisma.riderProfile.findMany({
      where: {
        verificationStatus: "APPROVED",
        isOnline: true,
        locationUpdatedAt: {
          gte: freshnessCutoff,
        },
      },
      select: {
        id: true,
        userId: true,
        fullName: true,
        phone: true,
        profilePhoto: true,
        riderType: true,
        rating: true,
        totalCompletedDeliveries: true,
        operatingCounty: true,
        operatingCity: true,
        currentLat: true,
        currentLng: true,
        locationUpdatedAt: true,
        user: {
          select: {
            name: true,
            phone: true,
          },
        },
      },
      take: 50,
    });

    // 3. Calculate distance and filter by radius
    const candidates = riders.map((r) => {
      let distanceKm = 0;
      if (
        storeLat !== null &&
        storeLng !== null &&
        r.currentLat !== null &&
        r.currentLng !== null
      ) {
        const meters = calculateDistance(storeLat, storeLng, r.currentLat, r.currentLng);
        distanceKm = Number((meters / 1000).toFixed(1));
      }

      return {
        id: r.id,
        userId: r.userId,
        name: r.fullName || r.user?.name || "Ghuba Rider",
        phone: r.phone || r.user?.phone || "",
        profilePhoto: r.profilePhoto,
        riderType: r.riderType || "MOTORBIKE",
        rating: r.rating || 5.0,
        totalDeliveries: r.totalCompletedDeliveries || 0,
        operatingArea: r.operatingCity || r.operatingCounty || "Nairobi",
        distanceKm,
        isNearby: distanceKm <= radiusKm,
      };
    });

    const nearbyRiders = candidates.filter((c) => c.isNearby);
    const effectiveList = nearbyRiders.length > 0 ? nearbyRiders : candidates;

    return json({
      success: true,
      count: effectiveList.length,
      totalOnline: riders.length,
      riders: effectiveList.slice(0, 20),
      stats: {
        onlineNearby: effectiveList.length,
        avgAcceptanceMins: 3,
        baseRate: 200,
        storeLat,
        storeLng,
      },
    });
  } catch (error: any) {
    console.error("[NEARBY_RIDERS_GET_ERROR]", error);
    return json({ success: false, message: error.message || "Failed to fetch riders" }, 500);
  }
}

