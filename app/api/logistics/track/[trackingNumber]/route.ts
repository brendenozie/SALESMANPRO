import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getAuthSession } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ trackingNumber: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const isAuthenticated = Boolean(session?.user?.id);

    const { trackingNumber } = await params;
    if (!trackingNumber) {
      return NextResponse.json({ error: "Tracking number required" }, { status: 400 });
    }

    const cleanTracking = trackingNumber.trim();
    const { searchParams } = new URL(req.url);
    const companySlug = searchParams.get("companySlug") || searchParams.get("slug");
    const companyIdParam = searchParams.get("companyId");

    let scopedCompanyId: string | undefined = companyIdParam || undefined;
    if (!scopedCompanyId && companySlug) {
      const company = await prisma.company.findFirst({
        where: { OR: [{ slug: companySlug }, { domain: companySlug }] },
        select: { id: true },
      });
      if (company) scopedCompanyId = company.id;
    }

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(cleanTracking);

    // Query by trackingNumber OR ObjectId (scoped by companyId if provided)
    const delivery = await prisma.delivery.findFirst({
      where: {
        ...(scopedCompanyId ? { companyId: scopedCompanyId } : {}),
        OR: [
          { trackingNumber: { equals: cleanTracking, mode: "insensitive" } },
          ...(isObjectId ? [{ id: cleanTracking }] : []),
          ...(isObjectId
            ? [
              {
                CustomerOrders: {
                  some: { id: cleanTracking },
                },
              },
            ]
            : []),
        ],
      },
      include: {
        CustomerOrders: {
          select: {
            id: true,
            status: true,
            totalPrice: true,
            paymentOption: true,
            createdAt: true,
          },
        },
        rider: {
          select: {
            id: true,
            name: true,
            phone: true,
            image: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            registration: true,
            model: true,
            type: true,
            status: true,
          },
        },
        driverProfile: {
          select: {
            id: true,
            experienceYears: true,
          },
        },
        tracking: {
          orderBy: { recordedAt: "asc" },
        },
        proofs: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        stops: {
          orderBy: { sequence: "asc" },
        },
      },
    });

    if (!delivery) {
      return NextResponse.json(
        { error: `No delivery record found matching "${cleanTracking}"` },
        { status: 404 }
      );
    }

    // Build timeline milestones based on status and recorded tracking events
    const timeline = delivery.tracking.map((t) => ({
      id: t.id,
      status: t.status,
      timestamp: t.recordedAt,
      location: t.locationName || (t.lat && t.lng ? `${t.lat.toFixed(4)}, ${t.lng.toFixed(4)}` : null),
      note: t.note,
    }));

    const maskAddress = (addr?: string | null) => {
      if (!addr) return null;
      const parts = addr.split(",").map((p) => p.trim()).filter(Boolean);
      return parts.length >= 2 ? parts.slice(-2).join(", ") : "Area Verified";
    };
    const maskName = (n?: string | null) => {
      if (!n) return "Recipient";
      const parts = n.trim().split(/\s+/);
      return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : `${parts[0][0]}***`;
    };

    // Sanitized driver info
    const driverInfo = delivery.rider
      ? {
        name: delivery.rider.name,
        phone: isAuthenticated && (delivery.status === "OUT_FOR_DELIVERY" || delivery.status === "IN_TRANSIT")
          ? delivery.rider.phone
          : null,
        image: delivery.rider.image,
        experienceYears: delivery.driverProfile?.experienceYears ?? 0,
        vehicle: delivery.vehicle
          ? `${delivery.vehicle.model} (${delivery.vehicle.registration})`
          : null,
      }
      : null;

    const proofOfDelivery = delivery.proofs?.[0]
      ? {
        type: delivery.proofs[0].type,
        recipientName: isAuthenticated
          ? delivery.proofs[0].recipientName
          : maskName(delivery.proofs[0].recipientName),
        signatureUrl: isAuthenticated ? delivery.proofs[0].signatureUrl : null,
        imageUrl: isAuthenticated ? delivery.proofs[0].imageUrl : null,
        timestamp: delivery.proofs[0].createdAt,
        notes: isAuthenticated ? delivery.proofs[0].notes : null,
      }
      : null;

    return NextResponse.json({
      success: true,
      data: {
        trackingNumber: delivery.trackingNumber,
        status: delivery.status,
        pickupAddress: isAuthenticated ? delivery.pickupAddress : maskAddress(delivery.pickupAddress),
        deliveryAddress: isAuthenticated ? delivery.deliveryAddress : maskAddress(delivery.deliveryAddress),
        packageDescription: delivery.packageDescription,
        packageWeightKg: delivery.packageWeightKg || delivery.weightKg,
        totalDistanceKm: delivery.totalDistanceKm,
        estimatedTravelTime: delivery.estimatedTravelTime,
        scheduledFor: delivery.scheduledFor,
        createdAt: delivery.createdAt,
        driver: driverInfo,
        timeline,
        proofOfDelivery,
        orders: delivery.CustomerOrders,
        stopsCount: delivery.stops.length,
      },
    });
  } catch (error: any) {
    console.error("Error fetching tracking details:", error);
    return NextResponse.json(
      { error: "Failed to retrieve tracking info" },
      { status: 500 }
    );
  }
}
