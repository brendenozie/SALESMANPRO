/**
 * app/api/admin/outreach/inbox/route.ts
 *
 * Unified Cross-Channel Communication Inbox API.
 * Provides unified queries across Email, WhatsApp, and SMS messages,
 * supports staff replies, and marks messages as reviewed.
 */

import { formatResponse } from "@/lib/formatResponse";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);

      const channel = searchParams.get("channel") || "ALL";
      const status = searchParams.get("status") || "ALL";
      const search = searchParams.get("search") || undefined;
      const leadId = searchParams.get("leadId") || undefined;
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "25", 10) || 25));

      const data = await CommunicationService.getHistory({
        companyId,
        channel,
        status,
        search,
        leadId,
        page,
        limit,
      });

      return formatResponse(true, data, "Inbox messages retrieved successfully", 200);
    } catch (error) {
      console.error("[outreach/inbox] Error:", error);
      return formatResponse(false, null, "Failed to retrieve inbox messages", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
