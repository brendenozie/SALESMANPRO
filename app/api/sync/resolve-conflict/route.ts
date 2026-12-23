import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { applyAuthoritativeStockMovement } from "@/lib/inventory/stockMovementLedger";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-POS-Device-Id, X-POS-Company-Id, X-POS-Store-Id",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * POST /api/sync/resolve-conflict
 * Resolves a `SyncConflictRecord` with an audited manager decision:
 * - `APPROVED_VARIANCE`: Accepts the physical oversell variance (keeps stock at 0 or adjusts if `adjustmentDelta` provided).
 * - `RESOLVED_SERVER`: Keeps server state.
 * - `RESOLVED_CLIENT`: Applies client state or stock adjustment.
 * - `DISMISSED`: Marks informational conflict reviewed.
 */
export const POST = withApiHandler(async (req, context) => {
  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      conflictId,
      companyId: requestedCompanyId,
      resolution,
      resolutionNotes,
      stockAdjustmentDelta,
    } = body;

    if (!conflictId) {
      return NextResponse.json(
        { success: false, error: "conflictId is required" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const tenantScope = await resolveStaffCompany(context.user,
      requestedCompanyId || req.headers.get("x-pos-company-id"), ["settings.company", "settings.store", "inventory.adjust"]);
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return NextResponse.json(
        {
          success: false,
          code: "TENANT_ISOLATION_VIOLATION",
          error: tenantScope.error || "Forbidden: Unauthorized tenant",
        },
        { status: tenantScope.status || 403, headers: CORS_HEADERS }
      );
    }

    const companyId = tenantScope.companyId;

    const existing = await prisma.syncConflictRecord.findFirst({
      where: {
        id: conflictId,
        companyId,
      },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Conflict record not found in this store" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const normalizedResolution = (
      resolution || "APPROVED_VARIANCE"
    ).toUpperCase();

    if (
      stockAdjustmentDelta !== undefined &&
      Number(stockAdjustmentDelta) !== 0 &&
      existing.entityId
    ) {
      const clientPayload = (existing.clientPayload as any) || {};
      await applyAuthoritativeStockMovement({
        companyId,
        storeId: existing.storeId,
        deviceId: "ADMIN_RECONCILIATION",
        operationId: `reconcile_${conflictId}_${Date.now()}`,
        marketplaceListingId: clientPayload.marketplaceListingId || null,
        productId: existing.entityId,
        delta: Number(stockAdjustmentDelta),
        movementType: "STOCK_ADJUSTMENT",
        reason:
          resolutionNotes ||
          `Manager conflict resolution for ${existing.conflictType}`,
        actorId: context.user?.id || null,
      });
    }

    const updated = await prisma.syncConflictRecord.update({
      where: { id: existing.id },
      data: {
        status: normalizedResolution,
        resolvedById: context.user?.id || null,
        resolvedAt: new Date(),
        resolutionNotes:
          resolutionNotes || `Resolved as ${normalizedResolution}`,
      },
    });

    if (existing.status === "OPEN" && existing.deviceId) {
      await prisma.registeredDevice
        .updateMany({
          where: {
            companyId,
            deviceId: existing.deviceId,
            conflictCount: { gt: 0 },
          },
          data: {
            conflictCount: { decrement: 1 },
          },
        })
        .catch(() => null);
    }

    return NextResponse.json(
      {
        success: true,
        conflict: updated,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    console.error("[SYNC_RESOLVE_CONFLICT_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to resolve conflict" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
});

