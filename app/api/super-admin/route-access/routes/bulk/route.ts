import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import {
  assertNoPrivilegeEscalation,
  requireRouteAccessSuperAdmin,
  RouteAccessAdminError,
} from "@/lib/route-access/adminAuth";
import { recordRouteAccessAudit } from "@/lib/route-access/audit";
import { invalidateRouteAccessCache } from "@/lib/route-access/cache";
import { isCriticalProtectedPath } from "@/lib/route-access/criticalRoutes";
import { getRouteAccessRepository } from "@/lib/route-access/repository";
import { RoutePolicyRecord } from "@/lib/route-access/types";

export const dynamic = "force-dynamic";

const bulkRouteSchema = z.object({
  routeIds: z.array(z.string().min(1)).min(1).max(250),
  action: z.enum([
    "ACTIVATE",
    "DEACTIVATE",
    "MARK_DEVELOPMENT",
    "MARK_TESTING",
    "RESTRICT_SUPER_ADMIN",
    "APPROVE_DISCOVERED",
  ]),
  confirmDisruptive: z.boolean().optional(),
  reason: z.string().min(3).max(500).optional(),
});

const DISRUPTIVE_ACTIONS = new Set([
  "DEACTIVATE",
  "MARK_DEVELOPMENT",
  "MARK_TESTING",
  "RESTRICT_SUPER_ADMIN",
]);

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const parsed = await parseJsonBody(req, bulkRouteSchema);
    if (!parsed.success) return parsed.response;

    const { routeIds, action, confirmDisruptive, reason } = parsed.data;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    if (DISRUPTIVE_ACTIONS.has(action) && !confirmDisruptive) {
      return NextResponse.json(
        {
          success: false,
          code: "CONFIRMATION_REQUIRED",
          error: `Bulk action '${action}' is potentially disruptive across ${routeIds.length} route(s) and requires explicit confirmDisruptive=true.`,
        },
        { status: 400 }
      );
    }

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const routeMap = new Map(bundle.routes.map((r) => [r.routeId, r]));

    const updated: RoutePolicyRecord[] = [];
    const skippedCritical: string[] = [];
    const notFound: string[] = [];

    for (const id of routeIds) {
      const existing = routeMap.get(id);
      if (!existing) {
        notFound.push(id);
        continue;
      }

      const isCritical = existing.isProtectedCritical || isCriticalProtectedPath(existing.pathPattern);
      if (isCritical && DISRUPTIVE_ACTIONS.has(action)) {
        skippedCritical.push(id);
        continue;
      }

      const next: RoutePolicyRecord = {
        ...existing,
        isManaged: true,
        lastModifiedById: admin.id,
        lastModifiedByEmail: admin.email,
        lastAuditedAt: new Date().toISOString(),
      };

      if (action === "ACTIVATE") {
        next.status = "ACTIVE";
        next.approvalStatus = "APPROVED";
      } else if (action === "DEACTIVATE") {
        next.status = "DISABLED";
      } else if (action === "MARK_DEVELOPMENT") {
        next.status = "DEVELOPMENT";
        if (next.accessScope === "PUBLIC") next.accessScope = "SELECTED_STORES";
      } else if (action === "MARK_TESTING") {
        next.status = "TESTING";
        next.approvalStatus = "IN_TESTING";
        if (next.accessScope === "PUBLIC") next.accessScope = "SELECTED_STORES";
      } else if (action === "RESTRICT_SUPER_ADMIN") {
        next.status = "RESTRICTED";
        next.accessScope = "SUPER_ADMIN_ONLY";
        next.requiredRoles = ["SUPER_ADMIN"];
      } else if (action === "APPROVE_DISCOVERED") {
        next.approvalStatus = "APPROVED";
        next.discoveryState = "SYNCED";
      }

      updated.push(next);
    }

    if (updated.length > 0) {
      await repo.bulkUpsertRoutePolicies(updated);
      await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
      await invalidateRouteAccessCache(`bulk_action:${action}`);
    }

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: `BULK_${action}`,
      targetType: "ROUTE",
      targetId: `bulk:${updated.length}_routes`,
      newConfig: {
        action,
        updatedRouteIds: updated.map((u) => u.routeId),
        skippedCritical,
        notFound,
      },
      reason: reason || `Bulk ${action} executed on ${updated.length} route(s)`,
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: "/api/super-admin/route-access/routes/bulk",
    });

    return NextResponse.json({
      success: true,
      data: {
        updatedCount: updated.length,
        skippedCritical,
        notFound,
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to execute bulk route update" },
      { status }
    );
  }
}
