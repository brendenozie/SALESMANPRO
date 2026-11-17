/**
 * app/api/admin/outreach/campaigns/route.ts
 *
 * Multi-channel campaigns API endpoint.
 * Supports listing campaigns and creating new campaigns.
 */

import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { CampaignService } from "@/lib/outreach/campaignService";
import { OutreachChannel } from "@/lib/outreach/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const createCampaignSchema = z.object({
  name: z.string().trim().min(1, "Campaign name is required"),
  objective: z.string().optional(),
  channel: z.string().trim().optional(),
  contentSubject: z.string().optional(),
  contentBody: z.string().trim().min(1, "Campaign message content is required"),
  headline: z.string().optional(),
  badgeText: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaUrl: z.string().optional(),
  audienceFilter: z.any().optional(),
  scheduledAt: z.string().optional().nullable(),
  autoApprove: z.boolean().optional(),
});

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));
      const status = searchParams.get("status");

      const where: any = { companyId };
      if (status && status !== "ALL") {
        where.status = status;
      }

      const skip = (page - 1) * limit;

      const [campaigns, total] = await Promise.all([
        prisma.outreachCampaign.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip,
          take: limit,
        }),
        prisma.outreachCampaign.count({ where }),
      ]);

      return formatResponse(
        true,
        {
          campaigns,
          pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
          },
        },
        "Campaigns retrieved successfully",
        200
      );
    } catch (error) {
      console.error("[outreach/campaigns] GET Error:", error);
      return formatResponse(false, null, "Failed to retrieve campaigns", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const userId = context.user?.id;
      if (!companyId || !userId) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const parsed = await parseJsonBody(req, createCampaignSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const {
        name,
        objective,
        channel,
        contentSubject,
        contentBody,
        headline,
        badgeText,
        ctaLabel,
        ctaUrl,
        audienceFilter,
        scheduledAt,
        autoApprove = false,
      } = parsed.data;

      const campaign = await CampaignService.createCampaign({
        companyId,
        name,
        objective,
        channel: (channel as OutreachChannel) || "WHATSAPP",
        contentSubject,
        contentBody,
        headline,
        badgeText,
        ctaLabel,
        ctaUrl,
        audienceFilter,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        approvedBy: autoApprove ? userId : undefined,
      });

      return formatResponse(true, campaign, "Campaign created successfully", 201);
    } catch (error) {
      console.error("[outreach/campaigns] POST Error:", error);
      return formatResponse(false, null, "Failed to create campaign", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
