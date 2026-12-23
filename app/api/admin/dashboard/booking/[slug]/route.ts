import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { isOwnRecordsOnly } from "@/lib/services/serviceAccess";
import { formatResponse } from "@/lib/formatResponse";
import { getBookingDashboardData } from "@/lib/multi-vertical-dashboard-service";

export const GET = withApiHandler(
  async (request, context) => {
    const slugOrId = context.params?.slug as string;

    if (!slugOrId) {
      return formatResponse(false, null, "Company ID is required", 400);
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
        return formatResponse(false, null, "Company not found", 404);
      }

      if (
        context.user?.role !== "SUPER_ADMIN" &&
        context.companyId &&
        company.id !== context.companyId
      ) {
        return formatResponse(
          false,
          null,
          "Forbidden: Cross-tenant dashboard access denied",
          403
        );
      }

      // Revenue and every customer: not for staff limited to their own work.
      const authCtx = await resolveAuthorizationContext(context.user as any, company.id);
      if (!hasAnyPermission(authCtx, ["services.manage", "finance.view", "reports.sales"]) || isOwnRecordsOnly(authCtx)) {
        return formatResponse(false, null, "You do not have access to business-wide figures.", 403);
      }

      const { searchParams } = new URL(request.url);
      const rawRange = searchParams.get("range");
      const range: "7d" | "30d" | "90d" =
        rawRange === "7d" || rawRange === "90d" ? rawRange : "30d";
      const refresh = searchParams.get("refresh") === "1";

      const companyId = company.id;
      const cacheKey = buildTenantCacheKey(companyId, "booking", { range });

      if (!refresh) {
        try {
          const cached = await cacheGet(cacheKey);
          if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
        } catch {
          // Ignore cache read error
        }
      }

      const responseData = await getBookingDashboardData(companyId, range);

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Failed to cache booking dashboard data:", e);
      }

      return formatResponse(true, responseData, "Booking dashboard fetched", 200);
    } catch (error) {
      console.error("Error fetching booking appointments dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(
        false,
        { message: "Failed to fetch dashboard data", error: errorMessage },
        "Failed to fetch dashboard data",
        500
      );
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  }
);
