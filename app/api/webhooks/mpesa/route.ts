import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import {
  processMpesaCallback,
  processMpesaC2bCallback,
} from "@/lib/whatsapp/payments/mpesaCallbackHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    // 1. Webhook Shared Secret / Passkey validation (timing-safe; fail-closed in production)
    const expectedSecret = process.env.MPESA_WEBHOOK_SECRET;
    if (!expectedSecret) {
      if (process.env.NODE_ENV === "production" && process.env.MPESA_ALLOW_UNVERIFIED_WEBHOOK !== "true") {
        console.error("❌ [MPESA_WEBHOOK_CONFIG_ERROR] MPESA_WEBHOOK_SECRET is not configured");
        return NextResponse.json(
          { success: false, error: "Webhook verification unavailable" },
          { status: 500 },
        );
      }
    } else {
      const incomingSecret =
        req.headers.get("x-mpesa-secret") ||
        req.nextUrl.searchParams.get("secret") ||
        "";

      const inBuf = Buffer.from(incomingSecret, "utf8");
      const expBuf = Buffer.from(expectedSecret, "utf8");
      if (inBuf.length !== expBuf.length || !crypto.timingSafeEqual(inBuf, expBuf)) {
        console.warn("❌ [MPESA_WEBHOOK_REJECTED] Invalid webhook secret");
        return NextResponse.json(
          { success: false, error: "Unauthorized: Invalid webhook secret" },
          { status: 401 },
        );
      }
    }

    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = requestPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsed_body.data as any;
    if (!body) {
      return NextResponse.json(
        { success: false, error: "Empty M-Pesa webhook payload" },
        { status: 400 },
      );
    }

    // 2. Handle C2B Paybill Confirmation (TransID + BillRefNumber)
    if (body.TransID && (body.BillRefNumber || body.BillRefNumber === "")) {
      const c2bResult = await processMpesaC2bCallback(body);
      return NextResponse.json(
        { ResultCode: 0, ResultDesc: "Accepted", ...c2bResult },
        { status: 200 },
      );
    }

    // 3. Handle STK Push (LNM Online) Callback
    if (body.Body?.stkCallback) {
      const stk = body.Body.stkCallback;
      if (!stk.CheckoutRequestID && !stk.MerchantRequestID) {
        return NextResponse.json(
          { success: false, error: "Missing CheckoutRequestID/MerchantRequestID" },
          { status: 400 },
        );
      }

      const result = await processMpesaCallback(body);
      return NextResponse.json(
        { ...result, ResultCode: 0, ResultDesc: "Accepted" },
        { status: 200 },
      );
    }

    return NextResponse.json(
      { success: false, error: "Unrecognized M-Pesa payload format" },
      { status: 400 },
    );
  } catch (error: any) {
    console.error("[MPESA_WEBHOOK_ERROR]:", error);
    return NextResponse.json(
      { success: false, error: "Server error processing M-Pesa callback" },
      { status: 500 },
    );
  }
}
