import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { getCoachDashboardData } from "@/lib/multi-vertical-dashboard-service";

export const GET = withApiHandler(
  async (_request, context) => {
    const rawCompanyIdentifier = context.params?.slug as string;

    if (!rawCompanyIdentifier) {
      return formatResponse(false, null, "Company identifier required", 400);
    }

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

    const tenantScope = await resolveAuthorizedCompany(context.user, companyRecord.id);
    if (!tenantScope.authorized) {
      return formatResponse(
        false,
        null,
        tenantScope.error || "Forbidden: Tenant access denied",
        tenantScope.status || 403,
      );
    }

    const companyId = companyRecord.id;
    const cacheKey = buildTenantCacheKey(companyId, "coach-dashboard", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch { }

    const responseData = await getCoachDashboardData(companyId);

    try {
      await cacheSet(cacheKey, responseData, 60);
    } catch { }

    return formatResponse(true, responseData, "Coach dashboard data loaded", 200);
  },
  { requireAuth: true, requireTenant: true },
);
