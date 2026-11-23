/**
 * app/api/admin/outreach/campaigns/seed-acquisition/route.ts
 *
 * Super Admin ONLY: Seeds the verified 6-step SalesmanPro Email Acquisition Sequence
 * in DRAFT mode (dailySendLimit: 25, batchSize: 25) for review & controlled rollout.
 */

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { GHUBA_PLATFORM_COMPANY_ID, isSuperAdminRole } from "@/lib/crm/constants";
import { CampaignService } from "@/lib/outreach/campaignService";

export const POST = withApiHandler(
  async (_req, context) => {
    if (!isSuperAdminRole(context.user?.role)) {
      return formatResponse(
        false,
        null,
        "Forbidden: Only Super Admin can seed the SalesmanPro Platform Acquisition Sequence.",
        403
      );
    }

    const campaign = await CampaignService.seedPlatformAcquisitionCampaign(
      GHUBA_PLATFORM_COMPANY_ID,
      context.user!.id
    );

    return formatResponse(
      true,
      campaign,
      "6-step SalesmanPro Email Acquisition Campaign created in DRAFT mode for review.",
      201
    );
  },
  { requireAuth: true, requireRateLimit: true }
);
