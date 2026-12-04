import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";
import { getHealthcareDashboardData } from "@/lib/multi-vertical-dashboard-service";

export const GET = withApiHandler(
  async (_request, { params, user, companyId: authorizedCompanyId }) => {
    const requestedSlugOrId = params?.slug as string;

    if (!requestedSlugOrId) {
      return formatResponse(false, null, "Company ID is required", 400);
    }

    const resolved = await resolveAuthorizedHealthcareCompany(
      authorizedCompanyId,
      requestedSlugOrId,
      user?.role,
    );
    if (resolved.error) return resolved.error;
    const companyId = resolved.company.id;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "healthcare", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const responseData = await getHealthcareDashboardData(companyId);

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Failed to cache healthcare dashboard data:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching healthcare dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(
        false,
        {
          message: "Failed to fetch dashboard data",
          error: errorMessage,
        },
        "Failed to fetch dashboard data",
        500,
      );
    }
  },
  { requireAuth: true, allowedRoles: HEALTHCARE_STAFF_ROLES },
);
