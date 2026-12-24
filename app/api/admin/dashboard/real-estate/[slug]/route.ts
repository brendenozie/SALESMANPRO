import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { getRealEstateDashboardData } from "@/lib/multi-vertical-dashboard-service";

export const GET = withApiHandler(
  async (_request, { params, user, authContext }) => {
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

    const scope = await resolveAuthorizedCompany(user, companyRecord.id);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(false, null, scope.error || "Forbidden", scope.status || 403);
    }

    const companyId = scope.companyId;
    const userId = user?.id;

    if (!userId) {
      return formatResponse(false, null, "User not identified in session", 401);
    }

    const cacheKey = buildTenantCacheKey(companyId, "real-estate-dashboard", { userId });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const data = await getRealEstateDashboardData(companyId, userId, authContext);

    const responseData = {
      ...data,
      totalProperties: data.metrics.totalProperties,
      activeListings: data.metrics.activeListings,
      pendingSales: (data.metrics.pendingOffersCount ?? 0) + (data.metrics.acceptedOffersCount ?? 0),
      totalAgents: data.metrics.totalAgents,
      newInquiriesToday: data.metrics.inquiriesToday,
      pendingShowings: data.metrics.scheduledShowingsCount,
      popularProperties: (data.topProperties || []).map((p) => ({
        id: p.id,
        title: p.name,
        views: p.views || 0,
      })),
    };

    try {
      await cacheSet(cacheKey, responseData, 60);
    } catch (e) {}

    return formatResponse(true, responseData, "Dashboard summary fetched", 200);
  },
  { requireAuth: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] }
);
