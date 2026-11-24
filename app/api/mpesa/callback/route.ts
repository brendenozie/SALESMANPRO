import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { processMpesaCallback } from "@/lib/whatsapp/payments/mpesaCallbackHandler";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function POST(req: Request) {
  try {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const callbackSecret = process.env.MPESA_CALLBACK_SECRET;
    if (callbackSecret) {
      const signature = req.headers.get("x-callback-signature") || "";
      const expected = crypto.createHmac("sha256", callbackSecret).update(JSON.stringify(body)).digest("hex");
      const sigBuf = Buffer.from(signature, "utf8");
      const expBuf = Buffer.from(expected, "utf8");
      if (!signature || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        console.warn("[MPESA_CALLBACK_REJECTED] Missing or invalid callback signature");
        return NextResponse.json({ success: false, error: "Invalid callback signature" }, { status: 401 });
      }
    }

    const result = await processMpesaCallback(body);

    return new NextResponse(JSON.stringify({ ...result, ResultCode: 0, ResultDesc: "Accepted" }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        ...CORS_HEADERS,
      },
    });
  } catch (error) {
    console.error("[MPESA_DARAJA_CALLBACK_ERROR]", error);
    // Safaricom Daraja callback contract: Always acknowledge with HTTP 200 { ResultCode: 0, ResultDesc: "Accepted" }
    // to acknowledge callback receipt and prevent Safaricom retry storms even if processing encounters an error.
    return new NextResponse(JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        ...CORS_HEADERS,
      },
    });
  }
}
