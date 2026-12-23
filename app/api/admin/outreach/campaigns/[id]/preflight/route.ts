/**
 * app/api/admin/outreach/campaigns/[id]/preflight/route.ts
 *
 * Pre-Send Verification & Campaign Safety Gate Report.
 */

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { CampaignSafetyService } from "@/lib/crm/campaignSafetyService";
import { resolveAuthorizedCrmScope } from "@/lib/crm/constants";

export const GET = withApiHandler(
  async (req, context) => {
    const { id } = await context.params;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Valid campaign ID is required", 400);
    }

    const { searchParams } = new URL(req.url);
    const scopeRes = resolveAuthorizedCrmScope({
      requestedScope: searchParams.get("scope"),
      userRole: context.user?.role,
      companyId: context.companyId!,
    });
    if (scopeRes.forbidden) return formatResponse(false, null, "Forbidden", 403);

    try {
      const report = await CampaignSafetyService.runPreflightCheck(
        id,
        scopeRes.effectiveCompanyId
      );
      return formatResponse(true, report, "Campaign preflight check completed", 200);
    } catch (err: any) {
      return formatResponse(false, null, err.message || "Preflight check failed", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage"], companyRecords: { id: "outreachCampaign" } }
);
