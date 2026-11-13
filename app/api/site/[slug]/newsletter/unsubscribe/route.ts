/**
 * app/api/site/[slug]/newsletter/unsubscribe/route.ts
 * Token-based Newsletter Unsubscribe Endpoint.
 */
import { NextRequest, NextResponse } from "next/server";
import { unsubscribeByToken } from "@/lib/blog/newsletterService";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.json({ error: "token is required" }, { status: 400 });
  try {
    await unsubscribeByToken(token);
    return NextResponse.json({ success: true, message: "You have been unsubscribed." });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Invalid token" }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  if (!body.token) return NextResponse.json({ error: "token is required" }, { status: 400 });
  try {
    await unsubscribeByToken(body.token);
    return NextResponse.json({ success: true, message: "You have been unsubscribed." });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Invalid token" }, { status: 400 });
  }
}

