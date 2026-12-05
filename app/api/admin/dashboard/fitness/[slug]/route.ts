import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { getFitnessDashboardData } from "@/lib/multi-vertical-dashboard-service";

export const GET = withApiHandler(
  async (request, { params, user, companyId: contextCompanyId }) => {
    const rawCompanyIdentifier = (params?.slug as string) || contextCompanyId || "";
    const { searchParams } = new URL(request.url);
    const locationId = searchParams.get("locationId") || undefined;
    const scope = await resolveAuthorizedCompany(user, rawCompanyIdentifier);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(
        false,
        { message: scope.error || "Authorized tenant companyId is required" },
        scope.error || "Forbidden",
        scope.status || 403
      );
    }
    const companyId = scope.companyId;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "fitness-dashboard-v3", { locationId: locationId || "all" });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}

      const responseData = await getFitnessDashboardData(companyId, locationId);

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch {}

      return formatResponse(true, responseData, "Fitness dashboard metrics retrieved", 200);
    } catch (error) {
      console.error("[FITNESS_DASHBOARD_FETCH_ERROR]", error);
      return formatResponse(false, { message: "Internal server error" }, "Error fetching fitness dashboard", 500);
    }
  },
  { requireAuth: true, requireTenant: true }
);
