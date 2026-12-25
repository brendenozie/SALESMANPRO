/** /api/admin/school-reports: the figures of the school reports page. */
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { getSchoolReports } from "@/lib/school/schoolReports";

export const GET = withApiHandler(
  async (_req: Request, context: any) => {
    // The company the caller was authorized for, also when the page sends a slug.
    const cacheKey = buildTenantCacheKey(context.companyId, "school-reports", {});
    const cached = await cacheGet(cacheKey).catch(() => null);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    const report = await getSchoolReports(context.companyId);
    await cacheSet(cacheKey, report, 60).catch(() => undefined);
    return formatResponse(true, report, "Reports fetched successfully", 200);
  },
  { requireAuth: true, requireTenant: true, companyFromSlug: true, requiredPermissions: ["school.view", "school.manage"] },
);
