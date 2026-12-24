import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isOwnRecordsOnly } from "@/lib/services/serviceAccess";
import {
  getTravelDashboardData,
  type TravelDashboardRange,
} from "@/lib/multi-vertical-dashboard-service";

const VALID_RANGES: TravelDashboardRange[] = ["7d", "30d", "90d", "all"];

export const GET = withApiHandler(
  async (request, { params, authContext }) => {
    // Figures for the whole business are not for people who only see their own work.
    if (isOwnRecordsOnly(authContext)) return formatResponse(false, null, "Open Bookings to see the work given to you", 403);
    const rawCompanyIdentifier = params?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier);
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const url = new URL(request.url);
    const rawRange = (url.searchParams.get("range") || "30d") as TravelDashboardRange;
    const range: TravelDashboardRange = VALID_RANGES.includes(rawRange) ? rawRange : "30d";

    const companyId = companyRecord.id;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "travel", { range });
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}

      const responseData = await getTravelDashboardData(companyId, range);

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Cache Set Error:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching travel dashboard data:", error);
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
  { requireAuth: true, requireTenant: true, companyFromSlug: true, requiredPermissions: ["services.view", "services.manage", "reports.sales"] },
);
