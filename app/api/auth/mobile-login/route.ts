import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { encode } from "next-auth/jwt";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { getAuthSecret } from "@/lib/auth/secret";
import { getCorsHeaders } from "@/lib/cors";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { parseJsonBody } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const mobileLoginSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("credentials"),
    email: z.string().email(),
    password: z.string().min(1),
  }),
  z.object({
    provider: z.literal("google"),
    idToken: z.string().min(10),
  }),
]);

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * POST /api/auth/mobile-login
 * Authenticates Ghuba mobile users (Buyers, Sellers, Riders, Admins) via
 * email/password or Google ID token, returning a 30-day NextAuth JWE Bearer token.
 */
export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:mobile-login:${clientIp}`, TIER_LIMITS.auth?.limit ?? 20, TIER_LIMITS.auth?.windowMs ?? 60_000)) {
    return NextResponse.json(
      { success: false, error: "Too many login attempts. Please wait a minute." },
      { status: 429, headers: CORS_HEADERS }
    );
  }

  try {
    const parsed = await parseJsonBody(req, mobileLoginSchema);
    if (!parsed.success) return parsed.response;
    const payload = parsed.data;

    let user: any = null;

    if (payload.provider === "credentials") {
      const cleanEmail = payload.email.trim().toLowerCase();
      user = await prisma.user.findUnique({ where: { email: cleanEmail } });

      if (!user || !user.password) {
        return NextResponse.json(
          { success: false, error: "Invalid email or password." },
          { status: 401, headers: CORS_HEADERS }
        );
      }

      if (user.isActive === false) {
        return NextResponse.json(
          { success: false, error: "This account has been deactivated. Please contact support." },
          { status: 403, headers: CORS_HEADERS }
        );
      }

      const valid = await bcrypt.compare(payload.password, user.password);
      if (!valid) {
        return NextResponse.json(
          { success: false, error: "Invalid email or password." },
          { status: 401, headers: CORS_HEADERS }
        );
      }
    } else {
      // Google ID token verification via Google's tokeninfo endpoint
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(payload.idToken)}`,
        { cache: "no-store" }
      );
      if (!verifyRes.ok) {
        return NextResponse.json(
          { success: false, error: "Invalid or expired Google sign-in token." },
          { status: 401, headers: CORS_HEADERS }
        );
      }

      const tokenInfo = (await verifyRes.json()) as {
        email?: string;
        email_verified?: string | boolean;
        name?: string;
        picture?: string;
        aud?: string;
        azp?: string;
      };

      const allowedAuds = new Set(
        [
          process.env.GOOGLE_CLIENT_ID,
          "966378031758-vb3cuqfvlf5dh8al9hqctnd84q5qbflp.apps.googleusercontent.com",
          "966378031758-mg4ia8mafdgqgpmaj72codssp5oe921r.apps.googleusercontent.com",
          "966378031758-h40ms9e34vm4ihmtmlg5c65gvk88s2t6.apps.googleusercontent.com",
          ...(process.env.GOOGLE_MOBILE_CLIENT_IDS || "").split(","),
        ]
          .map((s) => (s || "").trim())
          .filter(Boolean)
      );

      if (
        allowedAuds.size > 0 &&
        tokenInfo.aud &&
        !allowedAuds.has(tokenInfo.aud) &&
        (!tokenInfo.azp || !allowedAuds.has(tokenInfo.azp))
      ) {
        return NextResponse.json(
          { success: false, error: "Google token audience mismatch." },
          { status: 401, headers: CORS_HEADERS }
        );
      }

      if (!tokenInfo.email || (tokenInfo.email_verified !== true && tokenInfo.email_verified !== "true")) {
        return NextResponse.json(
          { success: false, error: "Google account email is not verified." },
          { status: 401, headers: CORS_HEADERS }
        );
      }

      const cleanEmail = tokenInfo.email.trim().toLowerCase();
      user = await prisma.user.findUnique({ where: { email: cleanEmail } });

      if (!user) {
        user = await prisma.user.create({
          data: {
            email: cleanEmail,
            name: tokenInfo.name || cleanEmail.split("@")[0],
            image: tokenInfo.picture || null,
            role: "USER",
            emailVerified: new Date(),
            isActive: true,
          },
        });
      } else if (user.isActive === false) {
        return NextResponse.json(
          { success: false, error: "This account has been deactivated." },
          { status: 403, headers: CORS_HEADERS }
        );
      }
    }

    // Resolve optional store/company for sellers without blocking buyers/riders
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          { userId: user.id },
          ...(user.companyId ? [{ id: user.companyId }] : []),
        ],
      },
      select: { id: true, name: true, slug: true, logoUrl: true, storeOrigin: true },
    });

    const maxAgeSeconds = 30 * 24 * 60 * 60; // 30 days
    const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();

    const token = await encode({
      token: {
        id: user.id,
        sub: user.id,
        name: user.name || null,
        email: user.email,
        image: user.image || null,
        role: user.role || "USER",
        companyId: company?.id || user.companyId || null,
      },
      secret: getAuthSecret(),
      maxAge: maxAgeSeconds,
    });

    return NextResponse.json(
      {
        success: true,
        token,
        tokenType: "Bearer",
        expiresIn: maxAgeSeconds,
        expiresAt,
        user: {
          id: user.id,
          name: user.name || "",
          email: user.email || "",
          phone: user.phone || "",
          image: user.image || null,
          role: user.role || "USER",
          companyId: company?.id || user.companyId || null,
          store: company || null,
        },
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (error: any) {
    console.error("[MobileLogin] Error:", error);
    return NextResponse.json(
      { success: false, error: "Authentication failed. Please try again." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
