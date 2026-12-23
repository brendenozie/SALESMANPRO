import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { canAccessStore } from "@/lib/rbac";
import { verifyRegisteredDeviceAccess } from "@/lib/sync/offlineGrantService";
import { processSyncOperationsBatch } from "@/lib/sync/syncCommandProcessor";
import { getHeadSequence } from "@/lib/sync/changeLogService";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";
import { resolveAuthorizationContext } from "@/lib/rbac/authorize";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-POS-Device-Id, X-POS-Company-Id, X-POS-Store-Id, X-Offline-Grant, Idempotency-Key",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * POST /api/sync/push
 * Unified idempotent batch push endpoint for Android, Windows Desktop, and Web POS.
 */
export const POST = withApiHandler(async (req, context) => {
  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const deviceId = (
      body.deviceId ||
      req.headers.get("x-pos-device-id") ||
      ""
    ).trim();
    const requestedCompanyId =
      body.companyId || req.headers.get("x-pos-company-id") || undefined;
    const storeId =
      body.storeId || req.headers.get("x-pos-store-id") || null;

    if (!deviceId) {
      return NextResponse.json(
        { success: false, error: "deviceId is required" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const tenantScope = await resolveStaffCompany(
      context.user,
      requestedCompanyId
    );
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return NextResponse.json(
        {
          success: false,
          code: "TENANT_ISOLATION_VIOLATION",
          error:
            tenantScope.error ||
            "Forbidden: Caller is not authorized for the target store tenant",
        },
        { status: tenantScope.status || 403, headers: CORS_HEADERS }
      );
    }

    const companyId = tenantScope.companyId;
    const isSyntheticFallbackStore = storeId === `store_${companyId}`;
    if (
      storeId &&
      !isSyntheticFallbackStore &&
      context.authContext &&
      !canAccessStore(context.authContext, storeId)
    ) {
      return NextResponse.json(
        {
          success: false,
          code: "STORE_SCOPE_VIOLATION",
          error: "Forbidden: Staff member is not assigned to this store/branch for offline sync",
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const operations = Array.isArray(body.operations) ? body.operations : [];

    // Enforce strict tenant isolation on every operation in the batch
              const spoofedOp = operations.find(
                (op: any) => op.companyId && op.companyId !== companyId
              );
              if(spoofedOp) {
                await prisma.syncConflictRecord
                  .create({
                    data: {
                      companyId,
                      storeId,
                      deviceId,
                      operationId: spoofedOp.operationId || "SPOOF_ATTEMPT",
                      entityType: spoofedOp.entityType || "UNKNOWN",
                      conflictType: "UNAUTHORIZED_DEVICE",
                      severity: "CRITICAL",
                      status: "OPEN",
                      clientPayload: {
                        attemptedCompanyId: spoofedOp.companyId,
                        authenticatedCompanyId: companyId,
                      },
                details: `Security alert: Device ${deviceId} attempted to push operation ${spoofedOp.operationId} for foreign tenant ${spoofedOp.companyId}.`,
          },
            })
          .catch(() => null);

      return NextResponse.json(
        {
          success: false,
          code: "TENANT_ISOLATION_VIOLATION",
          error: `Cross-tenant operation rejected for operationId=${spoofedOp.operationId}`,
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const offlineGrantToken =
      body.offlineGrantToken || req.headers.get("x-offline-grant") || null;
    const accessCheck = await verifyRegisteredDeviceAccess({
      companyId,
      deviceId,
      offlineGrantToken,
    });
    if (!accessCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: accessCheck.code || "DEVICE_REVOKED",
          error: accessCheck.reason || "Device access denied",
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const processed = await processSyncOperationsBatch({
      companyId,
      storeId,
      deviceId,
      actorUserId: context.user?.id || null,
      auth: await resolveAuthorizationContext(context.user as any, companyId),
      offlinePolicy:
        (accessCheck.device?.offlineStockPolicy as any) || undefined,
      operations,
    });

    const { headSequence } = await getHeadSequence(companyId);

    // Update device sync heartbeat
    await prisma.registeredDevice
      .updateMany({
        where: { companyId, deviceId },
        data: {
          lastHeartbeatAt: new Date(),
          lastSyncAt: new Date(),
        },
      })
      .catch(() => null);

    return NextResponse.json(
      {
        success: true,
        protocolVersion: 1,
        batchId: body.batchId || `batch_${Date.now()}`,
        results: processed.results,
        remappings: processed.remappings,
        headSequence,
        serverRevision: headSequence,
        serverTime: new Date().toISOString(),
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    console.error("[SYNC_PUSH_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Push synchronization failed" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
});

