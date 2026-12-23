/**
 * app/api/admin/outreach/campaigns/[id]/route.ts
 *
 * Campaign detail and lifecycle management actions.
 */

import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { CampaignService } from "@/lib/outreach/campaignService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const campaignActionSchema = z.object({
  action: z.enum(["approve", "execute", "pause", "resume", "cancel"]),
});

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid campaign ID is required", 400);
      }

      const campaign = await prisma.outreachCampaign.findFirst({
        where: { id, companyId },
        include: {
          messages: {
            orderBy: { createdAt: "desc" },
            take: 50,
          },
        },
      });

      if (!campaign) {
        return formatResponse(false, null, "Campaign not found", 404);
      }

      return formatResponse(true, campaign, "Campaign retrieved successfully", 200);
    } catch (error) {
      console.error("[outreach/campaigns/[id]] GET Error:", error);
      return formatResponse(false, null, "Failed to retrieve campaign", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage"], companyRecords: { id: "outreachCampaign" } }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const userId = context.user?.id;
      if (!companyId || !userId) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid campaign ID is required", 400);
      }

      const parsed = await parseJsonBody(req, campaignActionSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { action } = parsed.data;
      let result;

      switch (action) {
        case "approve":
          result = await CampaignService.approveCampaign(id, companyId, userId);
          break;

        case "execute":
          CampaignService.executeCampaign(id, companyId).catch((e) =>
            console.error("[CampaignAPI] Execute error:", e)
          );
          result = { message: "Campaign execution started" };
          break;

        case "pause":
          result = await CampaignService.pauseCampaign(id, companyId);
          break;

        case "resume":
          result = await CampaignService.resumeCampaign(id, companyId);
          break;

        case "cancel":
          result = await CampaignService.cancelCampaign(id, companyId);
          break;
      }

      return formatResponse(true, result, `Campaign action '${action}' applied successfully`, 200);
    } catch (error) {
      console.error("[outreach/campaigns/[id]] POST Error:", error);
      return formatResponse(false, null, "Failed to apply campaign action", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage"], companyRecords: { id: "outreachCampaign" } }
);
