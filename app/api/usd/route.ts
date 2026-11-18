import { NextResponse } from "next/server";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const res = await fetch("https://open.er-api.com/v6/latest/KES");
    const data = await res.json();
    return NextResponse.json({ usd: data?.rates?.USD || null });
  } catch (e) {
    console.error("USD conversion failed:", e);
    return NextResponse.json({ usd: null });
  }
}
