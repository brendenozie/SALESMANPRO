/**
 * app/api/admin/outreach/analytics/route.ts
 *
 * Provides aggregated analytics on delivery, responses, channel performance,
 * provider communication costs, and AI credit consumption.
 */

import { formatResponse } from "@/lib/formatResponse";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const analytics = await CommunicationService.getAnalytics(companyId);

      return formatResponse(true, analytics, "Outreach analytics retrieved successfully", 200);
    } catch (error) {
      console.error("[outreach/analytics] Error:", error);
      return formatResponse(false, null, "Failed to retrieve analytics", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
