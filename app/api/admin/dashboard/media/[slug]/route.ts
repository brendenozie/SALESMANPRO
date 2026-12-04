import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import {
  getMediaDashboardData,
  type MediaDashboardRange,
} from "@/lib/multi-vertical-dashboard-service";

const VALID_RANGES: MediaDashboardRange[] = ["7d", "30d", "90d", "all"];

export const GET = withApiHandler(
  async (request, { params, user }) => {
    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const rawCompanyIdentifier = resolvedParams?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier || "");
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true, slug: true },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const authRes = await resolveAuthorizedCompany(user as any, companyRecord.id);
    if (!authRes.authorized || !authRes.companyId) {
      return formatResponse(
        false,
        { message: authRes.error || "Forbidden: Tenant access denied" },
        "Forbidden",
        authRes.status || 403
      );
    }

    const { searchParams } = new URL(request.url);
    const rawRange = (searchParams.get("range") || "30d") as MediaDashboardRange;
    const range: MediaDashboardRange = VALID_RANGES.includes(rawRange) ? rawRange : "30d";
    const companyId = companyRecord.id;
    const userId = user?.id;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "media", { range });
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}

      const responseData = await getMediaDashboardData(companyId, userId, range);

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch {}

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching media dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(
        false,
        { message: "Failed to fetch dashboard data", error: errorMessage },
        "Error",
        500
      );
    }
  },
  { requireAuth: true }
);
