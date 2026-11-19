import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ghuba/orders/coordination/route.ts
 *
 * REST API for Ghuba Marketplace Order Coordination:
 * - Query order packages by store or across marketplace
 * - Availability checks, acceptance, rejection
 * - Fulfillment responsibility assignments
 * - Readiness for collection & rider handovers
 * - Settlement requests & admin payout approvals
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import {
  getGhubaOrderPackages,
  confirmProductAvailability,
  acceptStoreOrder,
  declineStoreOrder,
  setFulfillmentResponsibility,
  markReadyForCollection,
  recordHandoverToGhubaRider,
  dispatchStoreManagedDelivery,
  confirmOrderDelivery,
  requestOrderSettlement,
  approveAndSettleOrder,
} from "@/lib/orders/ghubaCoordinationService";

import { clampLimit } from "@/lib/api/pagination";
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

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId") || undefined;
    const stage = searchParams.get("stage") || undefined;
    const orderId = searchParams.get("orderId") || undefined;
    const search = searchParams.get("search") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 50, 100);
    const skip = parseInt(searchParams.get("skip") || "0", 10);

    const userRole = String((session.user as any)?.role || "").toUpperCase();
    const isAdmin = userRole === "ADMIN" || userRole === "SUPER_ADMIN";

    // If not admin, enforce that companyId belongs to user
    const userCompanyId = (session.user as any)?.companyId;
    const targetCompanyId = isAdmin ? companyId : (companyId || userCompanyId);

    const result = await getGhubaOrderPackages({
      companyId: targetCompanyId,
      stage,
      orderId,
      search,
      limit,
      skip,
    });

    return NextResponse.json({
      success: true,
      data: result.packages,
      total: result.total,
    });
  } catch (error: any) {
    console.error("[GHUBA_COORDINATION_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to fetch coordination orders" },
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
    const { action, orderId, companyId, ...data } = body;

    if (!action || !orderId) {
      return NextResponse.json(
        { success: false, error: "Missing required fields: action and orderId" },
        { status: 400 }
      );
    }

    const user = session.user as any;
    const userRole = String(user?.role || "").toUpperCase();
    const isPlatformAdmin = userRole === "ADMIN" || userRole === "SUPER_ADMIN";

    const actor = {
      id: user.id,
      name: user.name || "Operator",
      role: isPlatformAdmin ? ("GHUBA_ADMIN" as const) : ("STORE_OWNER" as const),
    };

    switch (action) {
      case "confirm_availability": {
        const isAvailable = Boolean(data.isAvailable);
        const estimatedPrepTime = data.estimatedPrepTime;
        const res = await confirmProductAvailability({
          orderId,
          companyId: companyId || user.companyId,
          isAvailable,
          estimatedPrepTime,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "accept_order": {
        const res = await acceptStoreOrder({
          orderId,
          companyId: companyId || user.companyId,
          estimatedPrepTime: data.estimatedPrepTime,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "decline_order": {
        const reason = data.reason;
        if (!reason) {
          return NextResponse.json({ success: false, error: "Decline reason is mandatory" }, { status: 400 });
        }
        const res = await declineStoreOrder({
          orderId,
          companyId: companyId || user.companyId,
          reason,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "set_responsibility": {
        if (!isPlatformAdmin) {
          return NextResponse.json(
            { success: false, error: "Only Ghuba administrators can reassign fulfillment responsibility" },
            { status: 403 }
          );
        }
        const responsibility = data.responsibility;
        if (responsibility !== "STORE_MANAGED" && responsibility !== "GHUBA_MANAGED") {
          return NextResponse.json(
            { success: false, error: "Invalid responsibility value. Must be STORE_MANAGED or GHUBA_MANAGED" },
            { status: 400 }
          );
        }
        const res = await setFulfillmentResponsibility({
          orderId,
          responsibility,
          actor,
          instructions: data.instructions,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "mark_ready": {
        const res = await markReadyForCollection({
          orderId,
          companyId: companyId || user.companyId,
          notes: data.notes,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "handover_rider": {
        const res = await recordHandoverToGhubaRider({
          orderId,
          companyId: companyId || user.companyId,
          riderName: data.riderName,
          riderPhone: data.riderPhone,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "dispatch_store": {
        const res = await dispatchStoreManagedDelivery({
          orderId,
          companyId: companyId || user.companyId,
          carrierName: data.carrierName,
          trackingRef: data.trackingRef,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "confirm_delivery": {
        const res = await confirmOrderDelivery({
          orderId,
          proofDetails: data.proofDetails,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "request_settlement": {
        const res = await requestOrderSettlement({
          orderId,
          companyId: companyId || user.companyId,
          requestedById: user.id,
          notes: data.notes,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      case "approve_settlement": {
        if (!isPlatformAdmin) {
          return NextResponse.json(
            { success: false, error: "Only Ghuba administrators can approve and settle payouts" },
            { status: 403 }
          );
        }
        const paymentReference = data.paymentReference;
        if (!paymentReference) {
          return NextResponse.json(
            { success: false, error: "Payment reference / transaction code is required" },
            { status: 400 }
          );
        }
        const res = await approveAndSettleOrder({
          orderId,
          companyId: companyId || data.companyId,
          adminId: user.id,
          paymentReference,
          payoutMethod: data.payoutMethod,
          notes: data.notes,
          actor,
        });
        return NextResponse.json({ success: true, data: res });
      }

      default:
        return NextResponse.json({ success: false, error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error: any) {
    console.error("[GHUBA_COORDINATION_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to process coordination action" },
      { status: 500 }
    );
  }
}

