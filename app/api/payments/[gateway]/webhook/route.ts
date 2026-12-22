import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
// app/api/payments/[gateway]/webhook/route.ts
import { NextResponse } from "next/server";
import { POST as handlePaystackWebhook } from "@/app/api/webhooks/paystack/route";

/**
 * Legacy webhook address. The live receivers are under app/api/webhooks/, and they verify
 * the provider's signature. This route must never update an order or payment itself.
 *
 * Paystack may still be configured to call this address, so its events are handed to the
 * signed receiver. The other providers were never processed here and are only acknowledged.
 */

export async function POST(req: Request, { params }: { params: Promise<{ gateway: string }> }) {
  const { gateway } = await params;

  // That receiver rejects events without a valid x-paystack-signature header.
  // Hand over before reading the body: the signature covers the raw bytes.
  if (gateway === "paystack") return handlePaystackWebhook(req);

  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  if (["mpesa", "ghuba", "stripe", "paypal"].includes(gateway)) {
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false, message: "Unknown provider" }, { status: 404 });
}
