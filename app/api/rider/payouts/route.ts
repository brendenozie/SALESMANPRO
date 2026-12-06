import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { RiderLedgerService } from "@/lib/payments/riderLedger";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// GET /api/rider/payouts: List past payouts
export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const rider = await prisma.riderProfile.findUnique({
      where: { userId: session.user.id },
      select: { id: true },
    });

    if (!rider) {
      return json({ success: false, message: "Rider profile not found." }, 404);
    }

    const payouts = await prisma.riderPayout.findMany({
      where: { riderProfileId: rider.id },
      orderBy: { requestedAt: "desc" },
      take: 100,
    });

    return json({ success: true, payouts });
  } catch (error: any) {
    console.error("[RIDER_PAYOUTS_GET_ERROR]", error);
    return json({ success: false, message: "Failed to load payouts" }, 500);
  }
}

// POST /api/rider/payouts: Request earnings withdrawal
export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const rider = await prisma.riderProfile.findUnique({
      where: { userId: session.user.id },
      select: { id: true, phone: true, mpesaPhone: true },
    });

    if (!rider) {
      return json({ success: false, message: "Rider profile not found." }, 404);
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { amount, payoutMethod = "MPESA", destinationAccount, phone } = body;

    if (!amount || Number(amount) <= 0) {
      return json({ success: false, message: "Valid positive amount required." }, 400);
    }

    const payout = await RiderLedgerService.requestPayout({
      riderProfileId: rider.id,
      amount: Number(amount),
      payoutMethod,
      destinationAccount: destinationAccount || phone || rider.mpesaPhone || rider.phone,
    });

    return json({
      success: true,
      message: `Payout request for KSH ${amount.toLocaleString()} submitted. It will be sent via ${payoutMethod}.`,
      payout,
    });
  } catch (error: any) {
    console.error("[RIDER_PAYOUT_REQUEST_ERROR]", error);
    const msg = error?.message || "Failed to submit payout request";
    const status = msg.toLowerCase().includes("insufficient") ? 409 : 400;
    return json({ success: false, message: msg }, status);
  }
}
