import { NextRequest, NextResponse } from "next/server";
import { requireRouteAccessSuperAdmin, RouteAccessAdminError } from "@/lib/route-access/adminAuth";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const pathQuery = (searchParams.get("path") || "").trim().toLowerCase();
    const nameQuery = (searchParams.get("name") || "").trim().toLowerCase();
    const moduleFilter = (searchParams.get("module") || "").trim().toLowerCase();
    const verticalFilter = (searchParams.get("vertical") || "").trim().toLowerCase();
    const methodFilter = (searchParams.get("method") || "").trim().toUpperCase();
    const statusFilter = (searchParams.get("status") || "").trim().toUpperCase();
    const scopeFilter = (searchParams.get("accessScope") || "").trim().toUpperCase();
    const classFilter = (searchParams.get("routeClass") || "").trim().toUpperCase();
    const typeFilter = (searchParams.get("routeType") || "").trim().toUpperCase();
    const roleFilter = (searchParams.get("role") || "").trim().toUpperCase();
    const envFilter = (searchParams.get("environment") || "").trim().toLowerCase();
    const riskFilter = (searchParams.get("risk") || "").trim().toUpperCase();
    const tenantFilter = (searchParams.get("tenant") || "").trim();
    const managedFilter = (searchParams.get("managed") || "").trim().toLowerCase();
    const expiredFilter = (searchParams.get("expired") || "").trim().toLowerCase();

    const sortBy = searchParams.get("sortBy") || "pathPattern";
    const sortDir = searchParams.get("sortDir") === "desc" ? -1 : 1;
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(10, parseInt(searchParams.get("pageSize") || "25", 10) || 25));

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const nowMs = Date.now();

    // If tenant filter provided, resolve whitelisted target keys for that tenant
    let tenantTargetSet: Set<string> | null = null;
    if (tenantFilter) {
      tenantTargetSet = new Set(
        bundle.whitelists
          .filter((w) => w.isActive && w.companyId === tenantFilter)
          .map((w) => w.targetKey)
      );
    }

    const modulesSet = new Set<string>();
    const verticalsSet = new Set<string>();
    for (const r of bundle.routes) {
      modulesSet.add(r.module);
      verticalsSet.add(r.vertical);
    }

    const filtered = bundle.routes.filter((r) => {
      if (q) {
        const hay = `${r.routeId} ${r.pathPattern} ${r.name} ${r.module} ${r.vertical} ${r.sourceFile}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (pathQuery && !r.pathPattern.toLowerCase().includes(pathQuery)) return false;
      if (nameQuery && !r.name.toLowerCase().includes(nameQuery)) return false;
      if (moduleFilter && moduleFilter !== "all" && r.module.toLowerCase() !== moduleFilter) return false;
      if (verticalFilter && verticalFilter !== "all" && r.vertical.toLowerCase() !== verticalFilter) return false;
      if (methodFilter && methodFilter !== "ALL" && r.httpMethod.toUpperCase() !== methodFilter) return false;
      if (statusFilter && statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (scopeFilter && scopeFilter !== "ALL" && r.accessScope !== scopeFilter) return false;
      if (classFilter && classFilter !== "ALL" && r.routeClass !== classFilter) return false;
      if (typeFilter && typeFilter !== "ALL" && r.routeType !== typeFilter) return false;
      if (riskFilter && riskFilter !== "ALL" && r.riskLevel !== riskFilter) return false;
      if (roleFilter && roleFilter !== "ALL" && !r.requiredRoles.map((x) => x.toUpperCase()).includes(roleFilter)) {
        return false;
      }
      if (envFilter && envFilter !== "all" && !r.allowedEnvironments.includes(envFilter as any)) {
        return false;
      }
      if (managedFilter === "managed" && !r.isManaged) return false;
      if (managedFilter === "unmanaged" && r.isManaged && r.approvalStatus !== "PENDING_REVIEW") return false;
      if (managedFilter === "orphaned" && !r.isOrphaned) return false;
      if (expiredFilter === "true" && (!r.expiresAt || Date.parse(r.expiresAt) >= nowMs)) return false;

      if (tenantTargetSet) {
        const matchesTenant =
          tenantTargetSet.has(r.routeId) ||
          (r.linkedFeatureFlagKey ? tenantTargetSet.has(r.linkedFeatureFlagKey) : false) ||
          tenantTargetSet.has(r.module);
        if (!matchesTenant) return false;
      }

      return true;
    });

    filtered.sort((a: any, b: any) => {
      const av = String(a[sortBy] ?? "");
      const bv = String(b[sortBy] ?? "");
      return av.localeCompare(bv) * sortDir;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const items = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    // Attach active whitelist count per returned route
    const wlCounts = new Map<string, number>();
    for (const w of bundle.whitelists) {
      if (!w.isActive) continue;
      if (w.expiresAt && Date.parse(w.expiresAt) < nowMs) continue;
      wlCounts.set(w.targetKey, (wlCounts.get(w.targetKey) || 0) + 1);
    }

    const enriched = items.map((r) => ({
      ...r,
      whitelistCount: wlCounts.get(r.routeId) || 0,
    }));

    return NextResponse.json({
      success: true,
      data: {
        items: enriched,
        pagination: {
          page: safePage,
          pageSize,
          total,
          totalPages,
        },
        facets: {
          modules: Array.from(modulesSet).sort(),
          verticals: Array.from(verticalsSet).sort(),
        },
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to query route inventory" },
      { status }
    );
  }
}
