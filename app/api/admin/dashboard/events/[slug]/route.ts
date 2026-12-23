import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { DashboardRange, getEventDashboardData } from "@/lib/events/dashboardData";

const VALID_RANGES = new Set<DashboardRange>(["7d", "30d", "90d", "all"]);

export const GET = withApiHandler(
  async (request, { params, companyId: authorizedCompanyId }) => {
    const slugOrId = (params?.slug as string) || authorizedCompanyId;
    const { searchParams } = new URL(request.url);
    const rawRange = (searchParams.get("range") || "30d") as DashboardRange;
    const range: DashboardRange = VALID_RANGES.has(rawRange) ? rawRange : "30d";

    if (!slugOrId) {
      return formatResponse(false, { message: "Company ID is required" }, "Company ID is required", 400);
    }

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

      const resolvedCompanyId = company.id;
      const cacheKey = buildTenantCacheKey(resolvedCompanyId, "events-dashboard-v2", { range });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}

      const responseData = await getEventDashboardData(resolvedCompanyId, range);

      try {
        await cacheSet(cacheKey, responseData, 45);
      } catch (e) {
        console.error("Failed to cache events dashboard data:", e);
      }

      return formatResponse(true, responseData, "Events dashboard data fetched", 200);
    } catch (error) {
      console.error("Error fetching admin dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage }, "Failed to fetch dashboard data", 500);
    }
  },
  {
    requireAuth: true,
    requireTenant: true, companyFromSlug: true,
    requireRateLimit: true,
    requiredPermissions: ["dashboard.view", "services.view", "services.manage"],
  },
);
