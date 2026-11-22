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
import { FeatureFlagRecord } from "@/lib/route-access/types";

export const dynamic = "force-dynamic";

const createFlagSchema = z.object({
  flagKey: z.string().trim().min(2).max(120).regex(/^[a-z0-9._-]+$/i),
  name: z.string().trim().min(2).max(150),
  description: z.string().max(500).optional().nullable(),
  module: z.string().trim().min(1).max(80),
  vertical: z.string().trim().min(1).max(80).default("platform"),
  status: z.enum(["ACTIVE", "DEVELOPMENT", "TESTING", "RESTRICTED", "DISABLED"]).default("DEVELOPMENT"),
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
    .default("SELECTED_STORES"),
  allowedRoles: z.array(z.string()).default([]),
  requiredPermissions: z.array(z.string()).default([]),
  allowedEnvironments: z
    .array(z.enum(["development", "staging", "production"]))
    .default(["development", "staging", "production"]),
  requiredPlanTier: z.string().nullable().optional(),
  requiredSubscriptionGate: z.string().nullable().optional(),
  dependencies: z.array(z.string()).default([]),
  linkedRouteIds: z.array(z.string()).default([]),
  rolloutPercentage: z.number().min(0).max(100).nullable().optional(),
  developmentVersion: z.string().nullable().optional(),
  featureOwner: z.string().nullable().optional(),
  testingNotes: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  reason: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });
    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    return NextResponse.json({
      success: true,
      data: {
        flags: bundle.flags,
        total: bundle.flags.length,
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch feature flags" },
      { status }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const parsed = await parseJsonBody(req, createFlagSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();

    const graph: Record<string, string[]> = { ...MODULE_DEPENDENCY_GRAPH };
    for (const f of bundle.flags) graph[f.flagKey] = f.dependencies || [];
    graph[body.flagKey] = body.dependencies || [];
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

    const record: FeatureFlagRecord = {
      flagKey: body.flagKey,
      name: body.name,
      description: body.description ?? null,
      module: body.module,
      vertical: body.vertical ?? "platform",
      status: body.status ?? "ACTIVE",
      accessScope: body.accessScope ?? "AUTHENTICATED",
      allowedRoles: body.allowedRoles ?? [],
      requiredPermissions: body.requiredPermissions ?? [],
      allowedEnvironments: body.allowedEnvironments ?? ["development", "staging", "production"],
      requiredPlanTier: body.requiredPlanTier ?? null,
      requiredSubscriptionGate: body.requiredSubscriptionGate ?? null,
      dependencies: body.dependencies ?? [],
      linkedRouteIds: body.linkedRouteIds ?? [],
      rolloutPercentage: body.rolloutPercentage ?? 100,
      developmentVersion: body.developmentVersion ?? null,
      featureOwner: body.featureOwner ?? null,
      testStatus: "IN_PROGRESS",
      approvalStatus: "APPROVED",
      testingNotes: body.testingNotes ?? null,
      expiresAt: body.expiresAt ?? null,
      isProtectedCritical: false,
      lastModifiedById: admin.id,
      lastModifiedByEmail: admin.email,
    };

    const saved = await repo.upsertFeatureFlag(record);
    await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
    await invalidateRouteAccessCache(`create_flag:${saved.flagKey}`);

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: "UPSERT_FEATURE_FLAG",
      targetType: "FEATURE_FLAG",
      targetId: saved.flagKey,
      newConfig: saved,
      reason: body.reason || `Created/updated capability flag ${saved.flagKey}`,
      expiresAt: saved.expiresAt,
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: "/api/super-admin/route-access/flags",
    });

    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save feature flag" },
      { status }
    );
  }
}
