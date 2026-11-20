import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

// 1. Add the context parameter here
async function createHandler(request: NextRequest, context: { params: any }) {
  const _clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  // Gather the headers available in the App Router environment so we can
  // pass the dynamic context into authOptions (host, cookie header, request URL).
  const headerList = await headers();
  const rawHost = headerList.get("x-forwarded-host") || headerList.get("host") || "";
  const host = rawHost.split(":")[0].trim().toLowerCase();
  const cookieHeader = headerList.get("cookie") || "";

  const options = authOptions({
    host,
    cookieHeader,
    requestUrl: request.url,
  });

  // NextAuth(...) returns a handler compatible with the App Router that accepts
  // the incoming NextRequest (with .nextUrl) and returns a Response.
  const handler = NextAuth(options as any);

  // 2. Pass context as the second argument
  return handler(request, context);
}

// 3. Receive the context parameter from Next.js in the GET and POST handlers
export async function GET(request: NextRequest, context: { params: any }) {
  return createHandler(request, context);
}

export async function POST(request: NextRequest, context: { params: any }) {
  return createHandler(request, context);
}
