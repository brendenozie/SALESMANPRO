import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { createReservation } from "@/lib/pos/restaurantReservationService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      companyId: rawCompanyId,
      slug,
      customerName,
      customerPhone,
      customerEmail,
      partySize,
      startTime,
      durationMinutes,
      specialRequests,
    } = body;

    if (!customerName || !customerPhone || !startTime || (!rawCompanyId && !slug)) {
      return NextResponse.json(
        {
          success: false,
          error: "companyId or slug, customerName, customerPhone, and startTime are required",
        },
        { status: 400 }
      );
    }

    let companyId = rawCompanyId;
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      const comp = await prisma.company.findFirst({
        where: { OR: [{ slug: slug || rawCompanyId }, { id: rawCompanyId || undefined }] },
        select: { id: true },
      });
      companyId = comp?.id;
    }

    if (!companyId) {
      return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
    }

    const reservation = await createReservation(companyId, {
      customerName,
      customerPhone,
      customerEmail,
      partySize: Number(partySize) || 2,
      startTime,
      durationMinutes: Number(durationMinutes) || 90,
      status: "PENDING",
      specialRequests,
      createdBy: "GUEST_WEB",
      autoAssignTable: true,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Reservation request received",
        data: reservation,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: "Failed to submit reservation" },
      { status: 409 }
    );
  }
}
