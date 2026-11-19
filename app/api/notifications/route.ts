/**
 * app/api/notifications/route.ts
 *
 * Authenticated API endpoint for listing notifications and publishing authorized store/platform events.
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/notifications/authHelper";
import { NotificationService } from "@/lib/notifications/notificationService";
import { NotificationEventContract, NotificationSeverity } from "@/lib/notifications/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
        { success: false, message: "Unauthorized: Please sign in." },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const { searchParams } = new URL(req.url);
    const unreadOnly = searchParams.get("unreadOnly") === "true";
    const severity = (searchParams.get("severity") as NotificationSeverity) || undefined;
    const eventType = searchParams.get("eventType") || undefined;
    const requestedCompanyId = searchParams.get("companyId") || undefined;
    const storeId = searchParams.get("storeId") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 20, 100);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    // Multi-tenant store scoping:
    // Only SUPER_ADMIN can view global / unscoped cross-store notifications.
    // Individual stores and non-super admins MUST be strictly scoped to their company.
    const isSuperAdmin = user.role === "SUPER_ADMIN";
    const effectiveCompanyId = isSuperAdmin
      ? requestedCompanyId
      : (requestedCompanyId || (user as any).companyId || undefined);

    const result = await NotificationService.getUserNotifications({
      userId: user.id,
      companyId: effectiveCompanyId,
      storeId,
      unreadOnly,
      severity,
      eventType,
      limit,
      offset,
    });

    return NextResponse.json(
      {
        success: true,
        data: result.items,
        total: result.total,
        unreadCount: result.unreadCount,
      },
      { headers: CORS_HEADERS }
    );
  } catch (error: any) {
    console.error("[API_GET_NOTIFICATIONS_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch notifications" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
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
    const { title, message, eventType, severity, companyId, storeId, recipientPolicy, actionUrl } = body;

    // Authorization: SuperAdmin or Company Admin
    const isSuperAdmin = user.role === "SUPER_ADMIN";
    const isCompanyAdmin =
      user.role === "ADMIN" && (user.companyId === companyId || !companyId);

    if (!isSuperAdmin && !isCompanyAdmin) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Administrative privileges required." },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const contract: NotificationEventContract = {
      title,
      message,
      eventType: eventType || "STORE_ANNOUNCEMENT",
      severity: severity || "INFO",
      companyId: isSuperAdmin ? companyId : user.companyId || companyId,
      storeId,
      actionUrl,
      actorId: user.id,
      actorRole: user.role,
      recipientPolicy: recipientPolicy || {
        type: isSuperAdmin && !companyId ? "SUPER_ADMINS" : "STORE_STAFF",
      },
    };

    const publishResult = await NotificationService.publishEvent(contract);

    return NextResponse.json(
      {
        success: publishResult.success,
        notificationId: publishResult.notificationId,
        recipientCount: publishResult.recipientCount,
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (error: any) {
    console.error("[API_POST_NOTIFICATION_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to create notification" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
