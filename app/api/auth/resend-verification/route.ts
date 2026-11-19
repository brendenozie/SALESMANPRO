import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { resendVerificationEmail } from "@/lib/auth/verification";
import { z } from "zod";

const resendVerificationSchema = z.object({
  email: z.string().trim().toLowerCase().email("A valid email address is required."),
  callbackUrl: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

    const rawBody = await req.json().catch(() => null);
    const parsed = resendVerificationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "A valid email address is required." },
        { status: 400 }
      );
    }
    const { email, callbackUrl } = parsed.data;

    const result = await resendVerificationEmail(email, callbackUrl);

    if (!result.success) {
      const status = result.cooldownRemainingSeconds ? 429 : 400;
      return NextResponse.json(
        {
          ok: false,
          error: result.message,
          cooldownRemainingSeconds: result.cooldownRemainingSeconds,
        },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      message: result.message,
      alreadyVerified: result.alreadyVerified ?? false,
    });
  } catch (err: any) {
    console.error("[ResendVerification API] Error:", err);
    return NextResponse.json(
      { ok: false, error: "An unexpected error occurred. Please try again." },
      { status: 500 }
    );
  }
}
