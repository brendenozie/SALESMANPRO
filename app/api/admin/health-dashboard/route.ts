import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";
import { getHealthcareDashboardData } from "@/lib/multi-vertical-dashboard-service";

async function getDashboardSummary(
  request: Request,
  context: { companyId?: string; user?: any },
) {
  const { searchParams } = new URL(request.url);
  const requestedIdentifier =
    searchParams.get("companyId") || searchParams.get("slug");

  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    requestedIdentifier,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const cacheKey = buildTenantCacheKey(companyId, "health-dashboard", {});
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const data = await getHealthcareDashboardData(companyId);

  try {
    await cacheSet(cacheKey, data, 60);
  } catch (e) {}

  return formatResponse(true, data, "Dashboard summary fetched successfully", 200);
}

export const GET = withApiHandler(getDashboardSummary, {
  requireAuth: true,
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
