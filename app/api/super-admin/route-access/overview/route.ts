import { NextRequest, NextResponse } from "next/server";
import { requireRouteAccessSuperAdmin, RouteAccessAdminError } from "@/lib/route-access/adminAuth";
import { getRouteAccessRepository } from "@/lib/route-access/repository";
import { getClusterPolicyVersion } from "@/lib/route-access/cache";
import { getCacheStats } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const nowMs = Date.now();

    const routes = bundle.routes;
    const flags = bundle.flags;
    const whitelists = bundle.whitelists;

    const statusCounts = {
      ACTIVE: 0,
      DEVELOPMENT: 0,
      TESTING: 0,
      RESTRICTED: 0,
      DISABLED: 0,
    };
    let unmanagedCount = 0;
    let orphanedCount = 0;
    let expiredRouteCount = 0;
    let unprotectedApiCount = 0;
    let authChangedCount = 0;

    for (const r of routes) {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
      if (!r.isManaged || r.approvalStatus === "PENDING_REVIEW") unmanagedCount++;
      if (r.isOrphaned) orphanedCount++;
      if (r.expiresAt && Date.parse(r.expiresAt) < nowMs) expiredRouteCount++;
      if ((r.routeType === "API" || r.routeType === "INTERNAL") && !r.serverProtected && r.routeClass !== "PUBLIC") {
        unprotectedApiCount++;
      }
      if (r.discoveryState === "AUTH_CHANGED") authChangedCount++;
    }

    const expiredWhitelistCount = whitelists.filter(
      (w) => w.expiresAt && Date.parse(w.expiresAt) < nowMs
    ).length;

    const securityWarnings: Array<{ severity: "HIGH" | "MEDIUM" | "LOW"; code: string; message: string }> = [];
    if (unprotectedApiCount > 0) {
      securityWarnings.push({
        severity: "HIGH",
        code: "APIS_MISSING_AUTH_SIGNALS",
        message: `${unprotectedApiCount} non-public API handlers lack explicit server auth detection signals.`,
      });
    }
    if (unmanagedCount > 0) {
      securityWarnings.push({
        severity: "MEDIUM",
        code: "UNMANAGED_ROUTES_PENDING",
        message: `${unmanagedCount} discovered route(s) are pending Super Admin review.`,
      });
    }
    if (expiredRouteCount + expiredWhitelistCount > 0) {
      securityWarnings.push({
        severity: "LOW",
        code: "EXPIRED_TESTING_GRANTS",
        message: `${expiredRouteCount} route(s) and ${expiredWhitelistCount} whitelist grant(s) have expired testing windows.`,
      });
    }
    if (authChangedCount > 0) {
      securityWarnings.push({
        severity: "HIGH",
        code: "AUTH_IMPLEMENTATION_DRIFT",
        message: `${authChangedCount} route(s) changed authorization implementation since last reconciliation.`,
      });
    }
    if (bundle.config.superAdminOwnedStoresPolicy !== "EXPLICIT_OPT_IN") {
      securityWarnings.push({
        severity: "MEDIUM",
        code: "SUPER_ADMIN_STORE_AUTO_EXPOSURE",
        message: `Super Admin-owned stores policy is set to ${bundle.config.superAdminOwnedStoresPolicy}.`,
      });
    }

    const [{ logs: recentAuditLogs }, snapshots, clusterVersion] = await Promise.all([
      repo.listAuditLogs({ limit: 15 }),
      repo.listSnapshots(10),
      getClusterPolicyVersion(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        summary: {
          totalRoutes: routes.length,
          activeRoutes: statusCounts.ACTIVE,
          developmentRoutes: statusCounts.DEVELOPMENT,
          testingRoutes: statusCounts.TESTING,
          restrictedRoutes: statusCounts.RESTRICTED,
          disabledRoutes: statusCounts.DISABLED,
          unmanagedRoutes: unmanagedCount,
          orphanedRoutes: orphanedCount,
          expiredAccessRoutes: expiredRouteCount,
          expiredWhitelists: expiredWhitelistCount,
          totalFeatureFlags: flags.length,
          activeFeatureFlags: flags.filter((f) => f.status === "ACTIVE").length,
          activeWhitelists: whitelists.filter(
            (w) => w.isActive && (!w.expiresAt || Date.parse(w.expiresAt) >= nowMs)
          ).length,
        },
        securityWarnings,
        recentChanges: recentAuditLogs,
        snapshots,
        config: bundle.config,
        cacheStats: {
          ...getCacheStats(),
          clusterPolicyVersion: clusterVersion,
        },
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load Route Access overview" },
      { status }
    );
  }
}
