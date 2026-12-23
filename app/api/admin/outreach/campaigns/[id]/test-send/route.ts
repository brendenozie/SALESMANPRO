/**
 * app/api/admin/outreach/campaigns/[id]/test-send/route.ts
 *
 * Sends a single preview/test email for a campaign step to verify rendering & delivery.
 */

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { CampaignService } from "@/lib/outreach/campaignService";
import { resolveAuthorizedCrmScope } from "@/lib/crm/constants";

const testSendSchema = z.object({
  testEmail: z.string().email("Valid test email is required"),
  stepOrder: z.number().int().min(1).max(12).optional(),
  scope: z.enum(["PLATFORM", "STORE"]).optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    const { id } = await context.params;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Valid campaign ID is required", 400);
    }

    const parsed = await parseJsonBody(req, testSendSchema);
    if (!parsed.success) return parsed.response;

    const scopeRes = resolveAuthorizedCrmScope({
      requestedScope: parsed.data.scope,
      userRole: context.user?.role,
      companyId: context.companyId!,
    });
    if (scopeRes.forbidden) return formatResponse(false, null, "Forbidden", 403);

    try {
      const result = await CampaignService.sendTestEmail({
        campaignId: id,
        companyId: scopeRes.effectiveCompanyId,
        testEmail: parsed.data.testEmail,
        stepOrder: parsed.data.stepOrder,
        userId: context.user?.id,
      });
      return formatResponse(
        result.success,
        result,
        result.success ? `Test email sent to ${parsed.data.testEmail}` : result.error || "Test send failed",
        result.success ? 200 : 422
      );
    } catch (err: any) {
      return formatResponse(false, null, err.message || "Test send failed", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage"], companyRecords: { id: "outreachCampaign", campaignId: "outreachCampaign" } }
);
