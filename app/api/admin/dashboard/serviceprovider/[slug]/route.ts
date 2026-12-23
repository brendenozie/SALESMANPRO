import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { isOwnRecordsOnly } from "@/lib/services/serviceAccess";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import {
  getServiceProviderDashboardData,
  type ServiceProviderPeriod,
} from "@/lib/services/serviceProviderDashboard";

const VALID_PERIODS = new Set<ServiceProviderPeriod>(["7d", "30d", "90d", "month"]);

export const GET = withApiHandler(
  async (request, { params, user }) => {
    const slugOrId = params?.slug as string;

    try {
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
      const company = await prisma.company.findFirst({
        where: {
          OR: [
            ...(isObjectId ? [{ id: slugOrId }] : []),
            { slug: slugOrId },
          ],
        },
        select: { id: true },
      });

      if (!company) {
        return formatResponse(false, { message: "Company not found" }, "Company not found", 404);
      }

      const authScope = await resolveAuthorizedCompany(user as any, company.id);
      if (!authScope.authorized) {
        return formatResponse(
          false,
          { message: authScope.error || "Forbidden" },
          authScope.error || "Forbidden",
          authScope.status,
        );
      }

      // Revenue and every customer: not for staff limited to their own work.
      const authCtx = await resolveAuthorizationContext(user as any, company.id);
      if (!hasAnyPermission(authCtx, ["services.manage", "finance.view", "reports.sales"]) || isOwnRecordsOnly(authCtx)) {
        return formatResponse(false, { message: "Forbidden" }, "You do not have access to business-wide figures.", 403);
      }

      const { searchParams } = new URL(request.url);
      const rawPeriod = (searchParams.get("period") || "30d") as ServiceProviderPeriod;
      const period: ServiceProviderPeriod = VALID_PERIODS.has(rawPeriod) ? rawPeriod : "30d";
      const bypassCache = searchParams.get("refresh") === "1";

      const cacheKey = buildTenantCacheKey(company.id, "serviceprovider", { period });

      if (!bypassCache) {
        try {
          const cached = await cacheGet(cacheKey);
          if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
        } catch {
          // Cache read errors should never fail the dashboard request
        }
      }

      const responseData = await getServiceProviderDashboardData(company.id, { period });

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Cache Set Error:", e);
      }

      return formatResponse(true, responseData, "Success", 200);
    } catch (error) {
      console.error("Error fetching service provider dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(
        false,
        { message: "Failed to fetch dashboard data", error: errorMessage },
        "Failed to fetch dashboard data",
        500,
      );
    }
  },
  { requireAuth: true },
);
