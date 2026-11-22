/**
 * lib/route-access/reconcile.ts
 *
 * Phase 6 — Automatic Route Discovery & Registry Reconciliation Engine.
 * Compares live codebase discovery (app/, actions/, lib/) against the stored
 * Route & Feature Access Registry to detect:
 * - Newly created routes
 * - Removed / orphaned routes
 * - Unregistered routes
 * - Stale route configurations
 * - Changed path patterns or source files
 * - Changed authorization implementations (via authSignatureHash)
 * - APIs missing server-side auth or route policies
 *
 * Migration Strategy:
 * Existing or newly discovered production routes are NEVER auto-blocked.
 * Newly discovered routes are safely registered as ACTIVE + PENDING_REVIEW
 * (`isManaged: false`, `discoveryState: "NEW_PENDING_REVIEW"`) for explicit Super Admin review.
 */

import { recordRouteAccessAudit } from "./audit";
import { invalidateRouteAccessCache } from "./cache";
import { discoverApplicationRoutes } from "./discovery";
import { getRouteAccessRepository } from "./repository";
import {
  ReconciliationDiffItem,
  ReconciliationReport,
  RouteAccessRepository,
  RoutePolicyRecord,
} from "./types";

export interface ReconcileOptions {
  rootDir?: string;
  discoveredOverride?: RoutePolicyRecord[];
}

export async function runReconciliation(
  repo: RouteAccessRepository = getRouteAccessRepository(),
  options: ReconcileOptions = {}
): Promise<{
  report: ReconciliationReport;
  discovered: RoutePolicyRecord[];
}> {
  let discoveredEntries: RoutePolicyRecord[];
  let codebaseCounts = {
    totalEntries: 0,
    pages: 0,
    apiHandlers: 0,
    serverActions: 0,
  };

  if (options.discoveredOverride) {
    discoveredEntries = options.discoveredOverride;
    codebaseCounts = {
      totalEntries: discoveredEntries.length,
      pages: discoveredEntries.filter((e) => e.routeType === "PAGE").length,
      apiHandlers: discoveredEntries.filter((e) => e.routeType === "API" || e.routeType === "INTERNAL").length,
      serverActions: discoveredEntries.filter((e) => e.routeType === "SERVER_ACTION").length,
    };
  } else {
    const res = discoverApplicationRoutes(options.rootDir || process.cwd());
    discoveredEntries = res.entries;
    codebaseCounts = {
      totalEntries: res.summary.totals.totalRoutes,
      pages: res.summary.totals.pages,
      apiHandlers: res.summary.totals.apiMethodHandlers,
      serverActions: res.summary.totals.serverActionHandlers,
    };
  }

  const bundle = await repo.getPolicyBundle();
  const existingById = new Map<string, RoutePolicyRecord>();
  const existingBySourceAndMethod = new Map<string, RoutePolicyRecord>();

  for (const r of bundle.routes) {
    existingById.set(r.routeId, r);
    existingBySourceAndMethod.set(`${r.httpMethod}:${r.sourceFile}`, r);
  }

  const discoveredById = new Map<string, RoutePolicyRecord>();
  for (const d of discoveredEntries) {
    discoveredById.set(d.routeId, d);
  }

  const newRoutes: ReconciliationDiffItem[] = [];
  const removedRoutes: ReconciliationDiffItem[] = [];
  const unregisteredRoutes: ReconciliationDiffItem[] = [];
  const staleConfigs: ReconciliationDiffItem[] = [];
  const changedPatterns: ReconciliationDiffItem[] = [];
  const changedAuthImpl: ReconciliationDiffItem[] = [];
  const apisMissingPolicies: ReconciliationDiffItem[] = [];

  for (const d of discoveredEntries) {
    const existing = existingById.get(d.routeId);
    if (!existing) {
      // Check if source file moved or pattern changed under same sourceFile + method
      const bySource = existingBySourceAndMethod.get(`${d.httpMethod}:${d.sourceFile}`);
      if (bySource && bySource.pathPattern !== d.pathPattern) {
        changedPatterns.push({
          routeId: d.routeId,
          pathPattern: d.pathPattern,
          httpMethod: d.httpMethod,
          sourceFile: d.sourceFile,
          reason: `Path pattern changed from '${bySource.pathPattern}' to '${d.pathPattern}'`,
          details: { previousRouteId: bySource.routeId, previousPattern: bySource.pathPattern },
        });
      } else {
        newRoutes.push({
          routeId: d.routeId,
          pathPattern: d.pathPattern,
          httpMethod: d.httpMethod,
          sourceFile: d.sourceFile,
          reason: "Newly discovered route not yet reviewed in registry",
        });
        unregisteredRoutes.push({
          routeId: d.routeId,
          pathPattern: d.pathPattern,
          httpMethod: d.httpMethod,
          sourceFile: d.sourceFile,
          reason: "Missing database/registry policy record",
        });
      }
    } else {
      if (!existing.isManaged || existing.approvalStatus === "PENDING_REVIEW") {
        unregisteredRoutes.push({
          routeId: existing.routeId,
          pathPattern: existing.pathPattern,
          httpMethod: existing.httpMethod,
          sourceFile: existing.sourceFile,
          reason: "Pending Super Admin review / unmanaged",
        });
      }
      if (
        existing.authSignatureHash &&
        d.authSignatureHash &&
        existing.authSignatureHash !== d.authSignatureHash
      ) {
        changedAuthImpl.push({
          routeId: d.routeId,
          pathPattern: d.pathPattern,
          httpMethod: d.httpMethod,
          sourceFile: d.sourceFile,
          reason: "Authorization implementation signature changed since last sync",
          details: {
            previousMechanisms: existing.existingAuthMechanisms,
            currentMechanisms: d.existingAuthMechanisms,
          },
        });
      }
      if (existing.sourceFile !== d.sourceFile) {
        staleConfigs.push({
          routeId: d.routeId,
          pathPattern: d.pathPattern,
          httpMethod: d.httpMethod,
          sourceFile: d.sourceFile,
          reason: `Source file relocated from '${existing.sourceFile}' to '${d.sourceFile}'`,
        });
      }
      if (existing.isOrphaned) {
        staleConfigs.push({
          routeId: d.routeId,
          pathPattern: d.pathPattern,
          httpMethod: d.httpMethod,
          sourceFile: d.sourceFile,
          reason: "Previously marked orphaned but re-detected in codebase",
        });
      }
    }

    if (
      (d.routeType === "API" || d.routeType === "INTERNAL") &&
      !d.serverProtected &&
      d.routeClass !== "PUBLIC" &&
      !d.isProtectedCritical
    ) {
      apisMissingPolicies.push({
        routeId: d.routeId,
        pathPattern: d.pathPattern,
        httpMethod: d.httpMethod,
        sourceFile: d.sourceFile,
        reason: "API handler lacks detectable server-side auth or explicit public policy",
      });
    }
  }

  for (const existing of bundle.routes) {
    if (!discoveredById.has(existing.routeId) && !existing.isOrphaned) {
      removedRoutes.push({
        routeId: existing.routeId,
        pathPattern: existing.pathPattern,
        httpMethod: existing.httpMethod,
        sourceFile: existing.sourceFile,
        reason: "Route present in registry but no longer found in codebase",
      });
    }
  }

  const report: ReconciliationReport = {
    scannedAt: new Date().toISOString(),
    codebaseCounts,
    registryCounts: {
      totalManagedOrKnown: bundle.routes.length,
      dbOverrides: bundle.routes.filter((r) => Boolean(r.id)).length,
    },
    newRoutes,
    removedRoutes,
    unregisteredRoutes,
    staleConfigs,
    changedPatterns,
    changedAuthImpl,
    apisMissingPolicies,
  };

  return { report, discovered: discoveredEntries };
}

/**
 * Safely reconciles codebase routes into the registry without ever blocking
 * existing or newly discovered production routes.
 */
export async function applySafeReconciliation(
  actor: { id: string; email: string; role: string },
  repo: RouteAccessRepository = getRouteAccessRepository(),
  options: ReconcileOptions = {}
): Promise<{
  report: ReconciliationReport;
  appliedCount: number;
}> {
  const { report, discovered } = await runReconciliation(repo, options);
  const bundle = await repo.getPolicyBundle();
  const existingMap = new Map<string, RoutePolicyRecord>();
  for (const r of bundle.routes) existingMap.set(r.routeId, r);

  const discoveredMap = new Map<string, RoutePolicyRecord>();
  for (const d of discovered) discoveredMap.set(d.routeId, d);

  const toPersist: RoutePolicyRecord[] = [];

  for (const d of discovered) {
    const existing = existingMap.get(d.routeId);
    if (!existing) {
      // Safe migration: register ACTIVE + PENDING_REVIEW so existing traffic is NOT broken
      toPersist.push({
        ...d,
        status: "ACTIVE",
        isManaged: false,
        approvalStatus: "PENDING_REVIEW",
        discoveryState: "NEW_PENDING_REVIEW",
        isOrphaned: false,
        lastModifiedById: actor.id,
        lastModifiedByEmail: actor.email,
      });
    } else {
      const authChanged =
        Boolean(existing.authSignatureHash) &&
        Boolean(d.authSignatureHash) &&
        existing.authSignatureHash !== d.authSignatureHash;
      const sourceChanged = existing.sourceFile !== d.sourceFile || existing.isOrphaned;

      if (authChanged || sourceChanged) {
        toPersist.push({
          ...existing,
          sourceFile: d.sourceFile,
          existingAuthMechanisms: d.existingAuthMechanisms,
          authSignatureHash: d.authSignatureHash,
          middlewareProtected: d.middlewareProtected,
          serverProtected: d.serverProtected,
          isOrphaned: false,
          discoveryState: authChanged ? "AUTH_CHANGED" : "SYNCED",
          lastModifiedById: actor.id,
          lastModifiedByEmail: actor.email,
        });
      }
    }
  }

  for (const item of report.removedRoutes) {
    const existing = existingMap.get(item.routeId);
    if (existing && !existing.isOrphaned) {
      toPersist.push({
        ...existing,
        isOrphaned: true,
        discoveryState: "ORPHANED",
        lastModifiedById: actor.id,
        lastModifiedByEmail: actor.email,
      });
    }
  }

  if (toPersist.length > 0) {
    await repo.bulkUpsertRoutePolicies(toPersist);
  }

  await repo.updateConfig({
    lastReconciledAt: report.scannedAt,
    lastReconciledSummary: {
      totalEntries: report.codebaseCounts.totalEntries,
      newCount: report.newRoutes.length,
      removedCount: report.removedRoutes.length,
      authChangedCount: report.changedAuthImpl.length,
      patternChangedCount: report.changedPatterns.length,
    },
    updatedById: actor.id,
    updatedByEmail: actor.email,
  });

  await recordRouteAccessAudit(repo, {
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "RECONCILE_REGISTRY",
    targetType: "RECONCILE",
    targetId: "global_registry",
    newConfig: {
      appliedCount: toPersist.length,
      newRoutes: report.newRoutes.length,
      removedRoutes: report.removedRoutes.length,
      changedAuthImpl: report.changedAuthImpl.length,
    },
    reason: "Automated codebase route discovery & safe reconciliation",
  });

  if (repo === getRouteAccessRepository()) {
    await invalidateRouteAccessCache("reconcile_registry");
  }

  return { report, appliedCount: toPersist.length };
}
