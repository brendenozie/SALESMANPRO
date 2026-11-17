import { NextRequest, NextResponse } from "next/server";
import { consumeVerificationToken } from "@/lib/auth/verification";
import { rateLimitAsync, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const email = (req.nextUrl.searchParams.get("email") || "").trim().toLowerCase();
  const token = req.nextUrl.searchParams.get("token") || "";

  const allowed = await rateLimitAsync(
    `verify_email:${ip}:${email || "anon"}`,
    TIER_LIMITS.auth.limit,
    TIER_LIMITS.auth.windowMs,
  );
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many verification attempts. Please try again later." },
      { status: 429 },
    );
  }

  if (!email || !token) {
    return NextResponse.json({ ok: false, error: "Invalid verification link." }, { status: 400 });
  }

  const ok = await consumeVerificationToken(email, token);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "This verification link is invalid or expired." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const token = String(body.token || "");

  const allowed = await rateLimitAsync(
    `verify_email:${ip}:${email || "anon"}`,
    TIER_LIMITS.auth.limit,
    TIER_LIMITS.auth.windowMs,
  );
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many verification attempts. Please try again later." },
      { status: 429 },
    );
  }

  if (!email || !token) {
    return NextResponse.json({ ok: false, error: "Invalid verification link." }, { status: 400 });
  }
  const ok = await consumeVerificationToken(email, token);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "This verification link is invalid or expired." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
