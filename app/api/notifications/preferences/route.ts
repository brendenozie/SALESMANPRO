/**
 * app/api/notifications/preferences/route.ts
 *
 * User and Store Notification Preferences Management API.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthenticatedUser } from "@/lib/notifications/authHelper";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user || !user.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const pref = await (prisma as any).notificationPreference.findUnique({
      where: { userId: user.id },
    });

    return NextResponse.json(
      {
        success: true,
        data: pref || {
          userId: user.id,
          emailEnabled: true,
          pushEnabled: true,
          inAppEnabled: true,
          quietHoursStart: null,
          quietHoursEnd: null,
          mutedEventTypes: [],
        },
      },
      { headers: CORS_HEADERS }
    );
  } catch (error: any) {
    console.error("[API_GET_PREFERENCES_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch preferences" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function PUT(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user || !user.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { emailEnabled, pushEnabled, inAppEnabled, quietHoursStart, quietHoursEnd, mutedEventTypes } = body;

    const updated = await (prisma as any).notificationPreference.upsert({
      where: { userId: user.id },
      update: {
        emailEnabled: typeof emailEnabled === "boolean" ? emailEnabled : undefined,
        pushEnabled: typeof pushEnabled === "boolean" ? pushEnabled : undefined,
        inAppEnabled: typeof inAppEnabled === "boolean" ? inAppEnabled : undefined,
        quietHoursStart: quietHoursStart !== undefined ? quietHoursStart : undefined,
        quietHoursEnd: quietHoursEnd !== undefined ? quietHoursEnd : undefined,
        mutedEventTypes: Array.isArray(mutedEventTypes) ? mutedEventTypes : undefined,
      },
      create: {
        userId: user.id,
        emailEnabled: typeof emailEnabled === "boolean" ? emailEnabled : true,
        pushEnabled: typeof pushEnabled === "boolean" ? pushEnabled : true,
        inAppEnabled: typeof inAppEnabled === "boolean" ? inAppEnabled : true,
        quietHoursStart: quietHoursStart || null,
        quietHoursEnd: quietHoursEnd || null,
        mutedEventTypes: Array.isArray(mutedEventTypes) ? mutedEventTypes : [],
      },
    });

    return NextResponse.json(
      { success: true, message: "Preferences updated", data: updated },
      { headers: CORS_HEADERS }
    );
  } catch (error: any) {
    console.error("[API_UPDATE_PREFERENCES_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to update preferences" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
