import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ghuba/orders/messages/route.ts
 *
 * Direct Order-Specific Communication API between Ghuba Administrators & Product Stores.
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { platformRoleOf } from "@/lib/auth/platformStaff";
import { requireStaffOf } from "@/lib/rbac/requireStaffOf";
import { storeHasOrder } from "@/lib/orders/storeHasOrder";
import { sendGhubaOrderMessage, getGhubaOrderMessages } from "@/lib/orders/ghubaCoordinationService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const user = session.user as any;
    const isPlatformAdmin = Boolean(await platformRoleOf(user));

    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get("orderId");
    const requestedCompanyId = searchParams.get("companyId") || undefined;

    if (!orderId) {
      return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
    }

    // A store reads its own conversation only
    let effectiveCompanyId = requestedCompanyId;
    if (!isPlatformAdmin) {
      const scope = await requireStaffOf(user, requestedCompanyId || user.companyId, ["orders.view", "orders.process"]);
      if (!scope.ok) return NextResponse.json({ success: false, error: scope.error }, { status: scope.status });
      effectiveCompanyId = scope.companyId;
    }
    const messages = await getGhubaOrderMessages(orderId, effectiveCompanyId);

    return NextResponse.json({ success: true, data: messages });
  } catch (error: any) {
    console.error("[GHUBA_ORDER_MESSAGES_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load messages" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { orderId, companyId, message, messageType, metadata } = body;

    if (!orderId || !message || !message.trim()) {
      return NextResponse.json(
        { success: false, error: "orderId and message are required" },
        { status: 400 }
      );
    }

    const user = session.user as any;
    const isPlatformAdmin = Boolean(await platformRoleOf(user));

    const senderRole = isPlatformAdmin ? ("GHUBA_ADMIN" as const) : ("STORE_OWNER" as const);
    let effectiveCompanyId = companyId || user.companyId;
    if (!isPlatformAdmin) {
      const scope = await requireStaffOf(user, effectiveCompanyId, ["orders.process"]);
      if (!scope.ok) return NextResponse.json({ success: false, error: scope.error }, { status: scope.status });
      effectiveCompanyId = scope.companyId;
      if (!(await storeHasOrder(orderId, effectiveCompanyId))) {
        return NextResponse.json({ success: false, error: "Order not found in your store" }, { status: 404 });
      }
    }

    if (!effectiveCompanyId) {
      return NextResponse.json(
        { success: false, error: "companyId is required" },
        { status: 400 }
      );
    }

    const createdMsg = await sendGhubaOrderMessage({
      orderId,
      companyId: effectiveCompanyId,
      senderId: user.id,
      senderRole,
      senderName: user.name || (isPlatformAdmin ? "Ghuba Admin" : "Store Manager"),
      message,
      messageType,
      metadata,
    });

    return NextResponse.json({ success: true, data: createdMsg });
  } catch (error: any) {
    console.error("[GHUBA_ORDER_MESSAGES_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to send message" },
      { status: 500 }
    );
  }
}

