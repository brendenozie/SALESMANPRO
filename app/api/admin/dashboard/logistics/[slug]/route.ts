import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { getLogisticsControlCentreData } from "@/lib/logistics/dashboardService";

export const GET = withApiHandler(
  async (_request, { params }) => {
    const session = await getAuthSession();
    if (!session?.user) {
      return formatResponse(false, null, "Unauthorized", 401);
    }

    const rawCompanyIdentifier = params?.slug as string;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier);
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true, name: true, category: true },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const scope = await resolveAuthorizedCompany(session.user, companyRecord.id);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(false, null, scope.error || "Forbidden", scope.status);
    }

    const companyId = scope.companyId;
    const cacheKey = buildTenantCacheKey(companyId, "logistics-dashboard", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const dashboardData = await getLogisticsControlCentreData(companyId, companyRecord.category || "");
    const responseData = {
      ...dashboardData,
      companyName: companyRecord.name,
    };

    try {
      await cacheSet(cacheKey, responseData, 60);
    } catch (e) {}

    return formatResponse(true, responseData, "Logistics dashboard data retrieved", 200);
  },
  { requireAuth: true },
);
