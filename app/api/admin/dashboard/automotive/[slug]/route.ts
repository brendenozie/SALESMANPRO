import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { getAutomotiveDashboardData } from "@/lib/multi-vertical-dashboard-service";

/** The same figures as the dashboard page, for clients that fetch them. */
export const GET = withApiHandler(
  async (_request, { params, user }) => {
    const rawCompanyIdentifier = (await params)?.slug as string;
    const tenantScope = await resolveAuthorizedCompany(user, rawCompanyIdentifier);
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return formatResponse(false, null, tenantScope.error || "Forbidden", tenantScope.status || 403);
    }
    try {
      return formatResponse(true, await getAutomotiveDashboardData(tenantScope.companyId, user?.id), "OK", 200);
    } catch (error) {
      console.error("[AUTOMOTIVE_DASHBOARD]", error);
      return formatResponse(false, null, "The dashboard could not be loaded", 500);
    }
  },
  { requireAuth: true, requiredPermissions: ["dashboard.view"] },
);
