/**
 * app/api/notifications/vapid-key/route.ts
 *
 * Exposes the public VAPID key for Web Push subscription registration.
 */

import { NextResponse } from "next/server";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
  process.env.VAPID_PUBLIC_KEY ||
  "BMPcgRURWIEZ1w_-PXGjpWsoyEHAxSaVb1Ij2t3iJe2gu_YHYg8AP0T680sIb3L6J7HiM5fNXOREVzASbHcKZTU";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return NextResponse.json({
    success: true,
    publicKey: VAPID_PUBLIC_KEY,
  });
}
