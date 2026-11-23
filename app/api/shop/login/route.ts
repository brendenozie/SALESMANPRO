import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getCorsHeaders } from "@/lib/cors";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import bcrypt from "bcryptjs";
import { encode } from "next-auth/jwt";
import { getAuthSecret } from "@/lib/auth/secret";

const storefrontPayloadSchema = z.object({}).passthrough();

// In-memory rate limiter
const loginAttempts: Record<string, { count: number; lastAttempt: number }> = {};
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

function withCors(json: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

// POST /api/shop/login (secured with bcrypt + NextAuth JWE)
export async function POST(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const ip = req.headers.get("x-forwarded-for") || "unknown";
    const now = Date.now();

    const record = loginAttempts[ip] || { count: 0, lastAttempt: now };
    if (now - record.lastAttempt < WINDOW_MS && record.count >= MAX_ATTEMPTS) {
      return withCors(
        { status: 429, message: "Too many login attempts. Please try again later." },
        429
      );
    }
    if (now - record.lastAttempt > WINDOW_MS) {
      record.count = 0;
    }
    record.count += 1;
    record.lastAttempt = now;
    loginAttempts[ip] = record;

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const raw = parsedBody.data as any;
    const email = (raw.email || raw.data?.email || "").trim().toLowerCase();
    const password = raw.password || raw.data?.password || "";

    if (!email || !password) {
      return withCors({ status: 400, message: "Missing login details" }, 400);
    }

    const userTypes = [
      { model: prisma.consumer, role: "CONSUMER" },
      { model: prisma.salesAgent, role: "SALES_AGENT" },
      { model: prisma.client, role: "CLIENT" },
      { model: prisma.user, role: "ADMIN" },
    ];

    let foundUser: any = null;
    let userRole: string | null = null;

    for (const { model, role } of userTypes) {
      const u = await (model as { findUnique: (args: any) => Promise<any> }).findUnique({ where: { email } });
      if (u) {
        foundUser = u;
        userRole = u.role || role;
        break;
      }
    }

    if (!foundUser || !foundUser.password) {
      return withCors({ status: 401, message: "Invalid email or password." }, 401);
    }

    const valid = await bcrypt.compare(password, foundUser.password);
    if (!valid) {
      return withCors({ status: 401, message: "Invalid email or password." }, 401);
    }

    const maxAgeSeconds = 30 * 24 * 60 * 60;
    const token = await encode({
      token: {
        id: foundUser.id,
        sub: foundUser.id,
        name: foundUser.name || null,
        email: foundUser.email,
        role: userRole || "CONSUMER",
        companyId: foundUser.companyId || null,
      },
      secret: getAuthSecret(),
      maxAge: maxAgeSeconds,
    });

    const { password: _pw, ...safeUser } = foundUser;

    return withCors(
      {
        status: 200,
        message: "Login successful",
        body: { ...safeUser, role: userRole, token },
      },
      200
    );
  } catch (error: any) {
    console.error("Login Error:", error);
    return withCors(
      { status: 500, message: "Internal server error" },
      500
    );
  }
}
