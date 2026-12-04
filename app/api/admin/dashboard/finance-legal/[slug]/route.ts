import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { getFinanceLegalDashboardData } from "@/lib/multi-vertical-dashboard-service";

export const GET = withApiHandler(
  async (request, { params }) => {
    const rawCompanyIdentifier = params?.slug as string;

    const auth = await authorizeFinanceTenant(request, null, rawCompanyIdentifier);
    if (!auth.authorized) {
      return auth.response;
    }

    const companyId = auth.companyId;
    const userId = auth.userId;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "finance-legal", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const responseData = await getFinanceLegalDashboardData(companyId, userId);

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Failed to cache finance/legal dashboard data:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching finance/legal dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage }, "Error", 500);
    }
  },
  { requireAuth: true, requiredPermissions: ["finance.view", "dashboard.view"] }
);
