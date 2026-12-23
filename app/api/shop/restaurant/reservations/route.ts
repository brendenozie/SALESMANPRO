import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { createReservation } from "@/lib/pos/restaurantReservationService";

import { z } from "zod";
import { DEFAULT_ORDER_POLICIES, isOpenAt, isRestaurantCompany } from "@/lib/restaurant/orderPolicies";

const storefrontPayloadSchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  customerName: z.string({ required_error: "Enter your name." }).trim().min(2, "Enter your name.").max(120),
  customerPhone: z.string({ required_error: "Enter your phone number." }).trim().refine((v) => v.replace(/\D/g, "").length >= 9, "Enter a valid phone number."),
  customerEmail: z.union([z.literal(""), z.string().email("Enter a valid email address.")]).nullish(),
  partySize: z.coerce.number().int().min(1).max(100, "Please call us for parties over 100.").default(2),
  startTime: z.string({ required_error: "Choose a date and time." }),
  durationMinutes: z.coerce.number().optional(),
  specialRequests: z.string().max(500).nullish(),
});
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsedBody = storefrontPayloadSchema.safeParse(raw);
    if (!parsedBody.success) {
      return NextResponse.json({ success: false, error: parsedBody.error.issues[0]?.message || "Check the form and try again." }, { status: 400 });
    }
    const body = parsedBody.data;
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

    const comp = await prisma.company.findFirst({
      where: rawCompanyId && /^[0-9a-fA-F]{24}$/.test(rawCompanyId) ? { id: rawCompanyId } : { slug: slug || rawCompanyId },
      select: { id: true, category: true, variant: true, openingHours: true },
    });
    const start = new Date(startTime);
    if (Number.isNaN(start.getTime()) || start.getTime() < Date.now()) {
      return NextResponse.json({ success: false, error: "Choose a time that is still to come." }, { status: 400 });
    }
    if (start.getTime() > Date.now() + 180 * 86_400_000) {
      return NextResponse.json({ success: false, error: "Tables can be booked up to six months ahead." }, { status: 400 });
    }
    if (comp && isOpenAt(comp.openingHours, DEFAULT_ORDER_POLICIES, start.getTime()) === false) {
      return NextResponse.json({ success: false, error: "We are closed at that time. Please choose another." }, { status: 409 });
    }
    const companyId = comp?.id;

    if (!comp || !companyId || !isRestaurantCompany(comp)) {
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
        // Only what the guest needs. The record also holds staff notes.
        data: { id: reservation.id, status: reservation.status, startTime: reservation.startTime, partySize: reservation.partySize },
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("[SHOP_RESERVATION_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to submit reservation" },
      { status: 409 }
    );
  }
}
