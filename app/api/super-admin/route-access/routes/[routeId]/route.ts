import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assertNoPrivilegeEscalation,
  requireRouteAccessSuperAdmin,
  RouteAccessAdminError,
} from "@/lib/route-access/adminAuth";
import { recordRouteAccessAudit } from "@/lib/route-access/audit";
import { invalidateRouteAccessCache } from "@/lib/route-access/cache";
import { isCriticalProtectedPath } from "@/lib/route-access/criticalRoutes";
import { detectDependencyCycles, MODULE_DEPENDENCY_GRAPH } from "@/lib/route-access/dependencies";
import { discoverApplicationRoutes } from "@/lib/route-access/discovery";
import { getRouteAccessRepository } from "@/lib/route-access/repository";
import { parseJsonBody } from "@/lib/api/parseBody";
import { RoutePolicyRecord } from "@/lib/route-access/types";

export const dynamic = "force-dynamic";

const patchRouteSchema = z
  .object({
    action: z
      .enum([
        "ACTIVATE",
        "DEACTIVATE",
        "MARK_DEVELOPMENT",
        "MARK_TESTING",
        "RESTRICT_SUPER_ADMIN",
        "RESTRICT_SELECTED_STORES",
        "RESTRICT_SELECTED_ROLES",
        "SET_EXPIRY",
        "EXTEND_TESTING",
        "RESET_DEFAULT",
        "APPROVE_DISCOVERED",
        "UPDATE_POLICY",
      ])
      .optional(),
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
    requiredRoles: z.array(z.string()).optional(),
    requiredPermissions: z.array(z.string()).optional(),
    allowedEnvironments: z.array(z.enum(["development", "staging", "production"])).optional(),
    requiredPlanTier: z.string().nullable().optional(),
    requiredSubscriptionGate: z.string().nullable().optional(),
    linkedFeatureFlagKey: z.string().nullable().optional(),
    dependencies: z.array(z.string()).optional(),
    rolloutPercentage: z.number().min(0).max(100).nullable().optional(),
    developmentVersion: z.string().nullable().optional(),
    featureOwner: z.string().nullable().optional(),
    testStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "PASSED", "FAILED", "BLOCKED"]).optional(),
    approvalStatus: z.enum(["APPROVED", "PENDING_REVIEW", "IN_TESTING", "DEPRECATED", "REJECTED"]).optional(),
    testingNotes: z.string().nullable().optional(),
    expiresAt: z.string().nullable().optional(),
    extendDays: z.number().min(1).max(365).optional(),
    reason: z.string().max(500).optional(),
  })
  .passthrough();

function decodeRouteId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ routeId: string }> }
) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });
    const { routeId: rawParam } = await context.params;
    const routeId = decodeRouteId(rawParam);

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const route = bundle.routes.find((r) => r.routeId === routeId);

    if (!route) {
      return NextResponse.json({ success: false, error: "Route not found" }, { status: 404 });
    }

    const whitelists = await repo.listWhitelists({ targetKey: route.routeId });
    const flagWhitelists = route.linkedFeatureFlagKey
      ? await repo.listWhitelists({ targetType: "FEATURE_FLAG", targetKey: route.linkedFeatureFlagKey })
      : [];
    const { logs: auditHistory } = await repo.listAuditLogs({ targetId: route.routeId, limit: 30 });

    const dependentRoutes = bundle.routes
      .filter((r) => r.dependencies.includes(route.routeId))
      .map((r) => ({ routeId: r.routeId, pathPattern: r.pathPattern, status: r.status }));

    const resolvedDeps = (route.dependencies || []).map((depKey) => {
      const f = bundle.flags.find((fl) => fl.flagKey === depKey);
      const rt = f ? null : bundle.routes.find((x) => x.routeId === depKey);
      return {
        key: depKey,
        kind: f ? "FEATURE_FLAG" : rt ? "ROUTE" : "MODULE",
        status: f?.status || rt?.status || "ACTIVE",
        name: f?.name || rt?.name || depKey,
      };
    });

    const isExpired = Boolean(route.expiresAt && Date.parse(route.expiresAt) < Date.now());

    return NextResponse.json({
      success: true,
      data: {
        route,
        dependenciesDetail: resolvedDeps,
        dependents: dependentRoutes,
        whitelists: [...whitelists, ...flagWhitelists],
        auditHistory,
        health: {
          isHealthy: route.status !== "DISABLED" && !route.isOrphaned && !isExpired,
          isExpired,
          isOrphaned: route.isOrphaned,
          isCriticalProtected: route.isProtectedCritical || isCriticalProtectedPath(route.pathPattern),
        },
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch route details" },
      { status }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ routeId: string }> }
) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const { routeId: rawParam } = await context.params;
    const routeId = decodeRouteId(rawParam);

    const parsed = await parseJsonBody(req, patchRouteSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    assertNoPrivilegeEscalation({
      actorRole: admin.role,
      targetRequiredRoles: body.requiredRoles,
      targetAccessScope: body.accessScope,
    });

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const existing = bundle.routes.find((r) => r.routeId === routeId);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Route not found in registry" }, { status: 404 });
    }

    const isCritical = existing.isProtectedCritical || isCriticalProtectedPath(existing.pathPattern);
    const action = body.action || "UPDATE_POLICY";

    if (
      isCritical &&
      (action === "DEACTIVATE" ||
        body.status === "DISABLED" ||
        body.status === "DEVELOPMENT" ||
        body.status === "RESTRICTED")
    ) {
      return NextResponse.json(
        {
          success: false,
          code: "CRITICAL_ROUTE_PROTECTED",
          error: `Route ${existing.pathPattern} is critical system/auth infrastructure and cannot be disabled or restricted.`,
        },
        { status: 403 }
      );
    }

    let next: RoutePolicyRecord = {
      ...existing,
      lastModifiedById: admin.id,
      lastModifiedByEmail: admin.email,
      lastAuditedAt: new Date().toISOString(),
      isManaged: true,
    };

    switch (action) {
      case "ACTIVATE":
        next.status = "ACTIVE";
        next.approvalStatus = "APPROVED";
        break;
      case "DEACTIVATE":
        next.status = "DISABLED";
        break;
      case "MARK_DEVELOPMENT":
        next.status = "DEVELOPMENT";
        if (next.accessScope === "PUBLIC") next.accessScope = "SELECTED_STORES";
        break;
      case "MARK_TESTING":
        next.status = "TESTING";
        next.approvalStatus = "IN_TESTING";
        if (next.accessScope === "PUBLIC") next.accessScope = "SELECTED_STORES";
        break;
      case "RESTRICT_SUPER_ADMIN":
        next.status = "RESTRICTED";
        next.accessScope = "SUPER_ADMIN_ONLY";
        next.requiredRoles = ["SUPER_ADMIN"];
        break;
      case "RESTRICT_SELECTED_STORES":
        next.status = "RESTRICTED";
        next.accessScope = "SELECTED_STORES";
        break;
      case "RESTRICT_SELECTED_ROLES":
        next.status = "RESTRICTED";
        next.accessScope = "AUTHORIZED_ROLES";
        if (body.requiredRoles) next.requiredRoles = body.requiredRoles;
        break;
      case "SET_EXPIRY":
        next.expiresAt = body.expiresAt ?? null;
        break;
      case "EXTEND_TESTING": {
        const base = existing.expiresAt && Date.parse(existing.expiresAt) > Date.now()
          ? new Date(existing.expiresAt)
          : new Date();
        base.setDate(base.getDate() + (body.extendDays ?? 14));
        next.expiresAt = base.toISOString();
        break;
      }
      case "APPROVE_DISCOVERED":
        next.isManaged = true;
        next.approvalStatus = "APPROVED";
        next.discoveryState = "SYNCED";
        break;
      case "RESET_DEFAULT": {
        const discovered = discoverApplicationRoutes(process.cwd()).entries.find(
          (e) => e.routeId === existing.routeId
        );
        if (discovered) {
          next = {
            ...discovered,
            id: existing.id,
            lastModifiedById: admin.id,
            lastModifiedByEmail: admin.email,
            lastAuditedAt: new Date().toISOString(),
          };
        } else {
          next.status = "ACTIVE";
          next.expiresAt = null;
          next.testingNotes = null;
        }
        break;
      }
      case "UPDATE_POLICY":
      default:
        break;
    }

    // Apply any explicit field overrides sent alongside action
    if (body.status && action === "UPDATE_POLICY") next.status = body.status;
    if (body.accessScope) next.accessScope = body.accessScope;
    if (body.requiredRoles !== undefined) next.requiredRoles = body.requiredRoles;
    if (body.requiredPermissions !== undefined) next.requiredPermissions = body.requiredPermissions;
    if (body.allowedEnvironments !== undefined) next.allowedEnvironments = body.allowedEnvironments;
    if (body.requiredPlanTier !== undefined) next.requiredPlanTier = body.requiredPlanTier;
    if (body.requiredSubscriptionGate !== undefined) next.requiredSubscriptionGate = body.requiredSubscriptionGate;
    if (body.linkedFeatureFlagKey !== undefined) next.linkedFeatureFlagKey = body.linkedFeatureFlagKey;
    if (body.dependencies !== undefined) next.dependencies = body.dependencies;
    if (body.rolloutPercentage !== undefined) next.rolloutPercentage = body.rolloutPercentage;
    if (body.developmentVersion !== undefined) next.developmentVersion = body.developmentVersion;
    if (body.featureOwner !== undefined) next.featureOwner = body.featureOwner;
    if (body.testStatus !== undefined) next.testStatus = body.testStatus;
    if (body.approvalStatus !== undefined) next.approvalStatus = body.approvalStatus;
    if (body.testingNotes !== undefined) next.testingNotes = body.testingNotes;
    if (body.expiresAt !== undefined && action !== "EXTEND_TESTING") next.expiresAt = body.expiresAt;

    // Validate no circular dependencies introduced
    if (next.dependencies && next.dependencies.length > 0) {
      const graph: Record<string, string[]> = { ...MODULE_DEPENDENCY_GRAPH };
      for (const f of bundle.flags) graph[f.flagKey] = f.dependencies || [];
      for (const r of bundle.routes) {
        if (r.dependencies.length > 0) graph[r.routeId] = r.dependencies;
      }
      graph[next.routeId] = next.dependencies;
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
    }

    const saved = await repo.upsertRoutePolicy(next);
    await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
    await invalidateRouteAccessCache(`route_patch:${action}:${saved.routeId}`);

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action,
      targetType: "ROUTE",
      targetId: saved.routeId,
      targetPath: saved.pathPattern,
      previousConfig: {
        status: existing.status,
        accessScope: existing.accessScope,
        requiredRoles: existing.requiredRoles,
        dependencies: existing.dependencies,
        expiresAt: existing.expiresAt,
      },
      newConfig: {
        status: saved.status,
        accessScope: saved.accessScope,
        requiredRoles: saved.requiredRoles,
        dependencies: saved.dependencies,
        expiresAt: saved.expiresAt,
      },
      reason: body.reason || `Admin action ${action}`,
      expiresAt: saved.expiresAt,
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: `/api/super-admin/route-access/routes/${saved.routeId}`,
    });

    return NextResponse.json({ success: true, data: saved });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update route policy" },
      { status }
    );
  }
}
