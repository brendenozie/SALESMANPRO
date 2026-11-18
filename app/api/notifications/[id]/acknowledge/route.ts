/**
 * app/api/notifications/[id]/acknowledge/route.ts
 *
 * Acknowledges an action-required notification.
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/notifications/authHelper";
import { NotificationService } from "@/lib/notifications/notificationService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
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

    const { id } = params;
    if (!id) {
      return NextResponse.json(
        { success: false, message: "Missing notification ID" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const success = await NotificationService.acknowledgeNotification(id, user.id);

    return NextResponse.json({ success }, { headers: CORS_HEADERS });
  } catch (error: any) {
    console.error("[API_ACKNOWLEDGE_NOTIFICATION_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to acknowledge notification" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
