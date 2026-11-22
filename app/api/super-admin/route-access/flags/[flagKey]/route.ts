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
import { detectDependencyCycles, MODULE_DEPENDENCY_GRAPH } from "@/lib/route-access/dependencies";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

const patchFlagSchema = z
  .object({
    name: z.string().optional(),
    description: z.string().nullable().optional(),
    status: z.enum(["ACTIVE", "DEVELOPMENT", "TESTING", "RESTRICTED", "DISABLED"]).optional(),
    accessScope: z
      .enum([
        "PUBLIC",
        "AUTHENTICATED",
        "AUTHORIZED_ROLES",
        "SUPER_ADMIN_ONLY",
        "ADMIN_ONLY",
        "SELECTED_TENANTS",
        "SELECTED_STORES",
        "SELECTED_USERS",
        "SELECTED_ENVIRONMENTS",
        "SELECTED_PLANS",
        "FEATURE_GROUP",
      ])
      .optional(),
    allowedRoles: z.array(z.string()).optional(),
    requiredPermissions: z.array(z.string()).optional(),
    allowedEnvironments: z.array(z.enum(["development", "staging", "production"])).optional(),
    requiredPlanTier: z.string().nullable().optional(),
    requiredSubscriptionGate: z.string().nullable().optional(),
    dependencies: z.array(z.string()).optional(),
    linkedRouteIds: z.array(z.string()).optional(),
    rolloutPercentage: z.number().min(0).max(100).nullable().optional(),
    developmentVersion: z.string().nullable().optional(),
    featureOwner: z.string().nullable().optional(),
    testStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "PASSED", "FAILED", "BLOCKED"]).optional(),
    approvalStatus: z.enum(["APPROVED", "PENDING_REVIEW", "IN_TESTING", "DEPRECATED", "REJECTED"]).optional(),
    testingNotes: z.string().nullable().optional(),
    expiresAt: z.string().nullable().optional(),
    reason: z.string().max(500).optional(),
  })
  .passthrough();

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ flagKey: string }> }
) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });
    const { flagKey: rawKey } = await context.params;
    const flagKey = decodeURIComponent(rawKey);

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const flag = bundle.flags.find((f) => f.flagKey === flagKey);
    if (!flag) {
      return NextResponse.json({ success: false, error: "Feature flag not found" }, { status: 404 });
    }
    const whitelists = await repo.listWhitelists({ targetType: "FEATURE_FLAG", targetKey: flagKey });
    return NextResponse.json({ success: true, data: { flag, whitelists } });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch feature flag" },
      { status }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ flagKey: string }> }
) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const { flagKey: rawKey } = await context.params;
    const flagKey = decodeURIComponent(rawKey);

    const parsed = await parseJsonBody(req, patchFlagSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const existing = bundle.flags.find((f) => f.flagKey === flagKey);
    if (!existing) {
      return NextResponse.json({ success: false, error: "Feature flag not found" }, { status: 404 });
    }

    const next = {
      ...existing,
      ...body,
      lastModifiedById: admin.id,
      lastModifiedByEmail: admin.email,
    };

    const graph: Record<string, string[]> = { ...MODULE_DEPENDENCY_GRAPH };
    for (const f of bundle.flags) graph[f.flagKey] = f.dependencies || [];
    graph[flagKey] = next.dependencies || [];
    const cycle = detectDependencyCycles(graph);
    if (cycle.hasCycle) {
      return NextResponse.json(
        {
          success: false,
          code: "CIRCULAR_DEPENDENCY",
          error: `Circular dependency rejected: ${cycle.cyclePath.join(" -> ")}`,
        },
        { status: 400 }
      );
    }

    const saved = await repo.upsertFeatureFlag(next);
    await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
    await invalidateRouteAccessCache(`patch_flag:${flagKey}`);

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: "UPDATE_FEATURE_FLAG",
      targetType: "FEATURE_FLAG",
      targetId: flagKey,
      previousConfig: existing,
      newConfig: saved,
      reason: body.reason || `Updated feature flag ${flagKey}`,
      expiresAt: saved.expiresAt,
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: `/api/super-admin/route-access/flags/${flagKey}`,
    });

    return NextResponse.json({ success: true, data: saved });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update feature flag" },
      { status }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ flagKey: string }> }
) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const { flagKey: rawKey } = await context.params;
    const flagKey = decodeURIComponent(rawKey);
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const deleted = await repo.deleteFeatureFlag(flagKey);
    if (!deleted) {
      return NextResponse.json({ success: false, error: "Feature flag not found" }, { status: 404 });
    }
    await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
    await invalidateRouteAccessCache(`delete_flag:${flagKey}`);

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: "DELETE_FEATURE_FLAG",
      targetType: "FEATURE_FLAG",
      targetId: flagKey,
      reason: `Deleted custom feature flag ${flagKey}`,
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: `/api/super-admin/route-access/flags/${flagKey}`,
    });

    return NextResponse.json({ success: true, deleted: true });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete feature flag" },
      { status }
    );
  }
}
