/**
 * app/api/services/availability/route.ts
 *
 * Public & Admin API for dynamic service time slot availability.
 * Explicitly sets requireAuth: false so storefront & Ghuba customers can check live slots.
 */

import { NextRequest, NextResponse } from "next/server";
import { calculateServiceAvailability } from "@/lib/services/availabilityEngine";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const date = searchParams.get("date") || new Date().toISOString().split("T")[0];
    const serviceId = searchParams.get("serviceId") || undefined;
    const staffId = searchParams.get("staffId") || undefined;
    const resourceId = searchParams.get("resourceId") || undefined;
    // Left out unless asked for, so the service's own length and the business's buffer apply.
    const duration = Math.min(720, Number(searchParams.get("duration")) || 0) || undefined;
    const buffer = Math.min(240, Number(searchParams.get("buffer")) || 0) || undefined;

    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return NextResponse.json(
        { success: false, error: "Valid companyId is required" },
        { status: 400 }
      );
    }

    const result = await calculateServiceAvailability({
      companyId,
      serviceId,
      staffId,
      resourceId,
      date,
      durationMinutes: duration,
      bufferTimeMinutes: buffer,
    });

    return NextResponse.json(result, { status: 200 });
  },
  {
    requireAuth: false,
    requireRateLimit: true,
  }
);
