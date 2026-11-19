import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest } from "next/server";

import { NextResponse } from "next/server";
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
  const rawProto = headerList.get("x-forwarded-proto");
  const proto = rawProto || (host.includes("localhost") || host.includes("127.0.0.1") ? "http" : "https");
  const cookieHeader = headerList.get("cookie") || "";

  // Do NOT mutate global process.env.NEXTAUTH_URL per request (concurrency race condition across tenant hosts).
  // Instead, ensure x-forwarded-host / x-forwarded-proto are preserved on the request for NextAuth v4.
  const reqHeaders = new Headers(request.headers);
  if (host && !reqHeaders.get("x-forwarded-host")) {
    reqHeaders.set("x-forwarded-host", rawHost);
  }
  if (!reqHeaders.get("x-forwarded-proto")) {
    reqHeaders.set("x-forwarded-proto", proto);
  }
  const scopedRequest = new Request(request.url, {
    method: request.method,
    headers: reqHeaders,
    body: request.method !== "GET" && request.method !== "HEAD" ? request.body : undefined,
    // @ts-ignore - duplex required in Node fetch/Request when forwarding a stream body
    duplex: request.method !== "GET" && request.method !== "HEAD" ? "half" : undefined,
  });

  const options = authOptions({
    host,
    cookieHeader,
    requestUrl: request.url,
  });

  // NextAuth(...) returns a handler compatible with the App Router that accepts
  // the incoming Request and returns a Response. We construct it per-request so
  // authOptions can use the dynamic context.
  const handler = NextAuth(options as any);

  // 2. Pass context as the second argument
  return handler(scopedRequest as any, context);
}

// 3. Receive the context parameter from Next.js in the GET and POST handlers
export async function GET(request: NextRequest, context: { params: any }) {
  return createHandler(request, context);
}

export async function POST(request: NextRequest, context: { params: any }) {
  return createHandler(request, context);
}
