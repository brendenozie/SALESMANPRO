/**
 * app/api/admin/leads/analytics/route.ts
 *
 * Real, unfabricated CRM Acquisition & Data Quality Analytics API.
 */

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCrmScope } from "@/lib/crm/constants";
import { LeadService } from "@/lib/crm/leadService";
import { getActivePlatformGatewaySummary } from "@/lib/email/contextResolver";

export const GET = withApiHandler(
  async (req, context) => {
    const { searchParams } = new URL(req.url);
    const scopeRes = resolveAuthorizedCrmScope({
      requestedScope: searchParams.get("scope"),
      userRole: context.user?.role,
      companyId: context.companyId!,
    });

    if (scopeRes.forbidden) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const analytics = await LeadService.getDashboardAnalytics(
      scopeRes.effectiveCompanyId,
      scopeRes.scope
    );

    const emailGateway =
      scopeRes.scope === "PLATFORM" ? getActivePlatformGatewaySummary() : null;

    return formatResponse(
      true,
      {
        crmScope: scopeRes.scope,
        companyId: scopeRes.effectiveCompanyId,
        ...analytics,
        emailGateway,
      },
      "CRM analytics calculated successfully",
      200
    );
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view"] }
);
