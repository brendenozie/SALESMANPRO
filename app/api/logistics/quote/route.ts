import { NextRequest, NextResponse } from "next/server";
import { calculateDeliveryQuote, estimateDistanceKm } from "@/lib/logistics-pricing";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      companySlug,
      companyId,
      pickupAddress,
      dropoffAddress,
      deliveryAddress,
      pickupCoords,
      dropoffCoords,
      weightKg,
      packageType,
      serviceType,
      vehicleType,
      isFragile,
      requiresColdChain,
      declaredValue,
      isInsured,
      customDistanceKm,
      movingDetails,
    } = body;

    const resolvedDropoff = (dropoffAddress || deliveryAddress || "").trim();
    const resolvedPickup = (pickupAddress || "").trim();

    if (!resolvedPickup || !resolvedDropoff) {
      return NextResponse.json(
        { error: "Both pickup address and destination address are required" },
        { status: 400 }
      );
    }

    // Resolve company if slug provided
    let targetCompanyId = companyId;
    let currency = "KES";
    if (companySlug && !targetCompanyId) {
      const company = await prisma.company.findFirst({
        where: {
          OR: [{ slug: companySlug }, { domain: companySlug }],
        },
        select: { id: true, currency: true },
      });
      if (company) {
        targetCompanyId = company.id;
        currency = company.currency || "KES";
      }
    } else if (targetCompanyId) {
      const company = await prisma.company.findUnique({
        where: { id: targetCompanyId },
        select: { currency: true },
      });
      if (company?.currency) currency = company.currency;
    }

    const distanceKm =
      customDistanceKm && customDistanceKm > 0
        ? Number(customDistanceKm)
        : undefined;

    const quote = calculateDeliveryQuote({
      pickupAddress: resolvedPickup,
      deliveryAddress: resolvedDropoff,
      pickupCoords,
      dropoffCoords,
      distanceKm,
      weightKg: Number(weightKg) || 1,
      packageType,
      serviceType: serviceType || "STANDARD",
      vehicleType,
      isFragile: Boolean(isFragile),
      requiresColdChain: Boolean(requiresColdChain),
      packageValue: declaredValue ? Number(declaredValue) : 0,
      isInsured: Boolean(isInsured),
      currency,
      movingDetails,
    });

    return NextResponse.json({
      success: true,
      currency,
      quote,
    });
  } catch (error: any) {
    console.error("Error calculating delivery quote:", error);
    return NextResponse.json(
      { error: "Failed to calculate quote" },
      { status: 500 }
    );
  }
}
