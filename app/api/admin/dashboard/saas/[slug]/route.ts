import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getSaaSDashboardData, SaaSPeriod } from "@/lib/saas/saasDashboardService";

export const GET = withApiHandler(
  async (request, context) => {
    const rawCompanyIdentifier = context.params?.slug as string;
    const { searchParams } = new URL(request.url);
    const rawPeriod = searchParams.get("period") || "30d";
    const period: SaaSPeriod = (["7d", "30d", "90d", "12m"].includes(rawPeriod)
      ? rawPeriod
      : "30d") as SaaSPeriod;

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

    const role = String(context.user?.role || "").toUpperCase();
    if (role !== "SUPER_ADMIN" && context.companyId && companyRecord.id !== context.companyId) {
      return formatResponse(false, null, "Forbidden: Tenant access denied", 403);
    }

    const companyId = companyRecord.id;
    const cacheKey = buildTenantCacheKey(companyId, "saas-dashboard-v2", { period });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const responseData = await getSaaSDashboardData(companyId, period);

    try {
      await cacheSet(cacheKey, responseData, 60);
    } catch {}

    return formatResponse(true, responseData, "SaaS dashboard data loaded", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: [
      "SUPER_ADMIN",
      "ADMIN",
      "STAFF",
      "MANAGER",
      "FINANCE",
      "FINANCE_OFFICER",
      "ANALYST",
    ],
  },
);
