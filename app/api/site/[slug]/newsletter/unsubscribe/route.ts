/**
 * app/api/site/[slug]/newsletter/unsubscribe/route.ts
 * Token-based Newsletter Unsubscribe Endpoint.
 */
import { NextRequest, NextResponse } from "next/server";
import { unsubscribeByToken } from "@/lib/blog/newsletterService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
/** Shown to people who follow the link in an email. */
function page(message: string, status: number) {
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Newsletter</title><style>:root{color-scheme:light dark}body{font:16px/1.6 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}</style></head><body><main><p>${message}</p><p><a href="/">Go to the website</a></p></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

export async function GET(request: NextRequest) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const wantsPage = (request.headers.get("accept") || "").includes("text/html");
  const token = request.nextUrl.searchParams.get("token") || "";
  try {
    await unsubscribeByToken(token);
    const message = "You have been unsubscribed.";
    return wantsPage ? page(message, 200) : NextResponse.json({ success: true, message });
  } catch {
    const error = "This unsubscribe link is not valid.";
    return wantsPage ? page(error, 400) : NextResponse.json({ error }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  if (!body.token) return NextResponse.json({ error: "token is required" }, { status: 400 });
  try {
    await unsubscribeByToken(body.token);
    return NextResponse.json({ success: true, message: "You have been unsubscribed." });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Invalid token" }, { status: 400 });
  }
}

