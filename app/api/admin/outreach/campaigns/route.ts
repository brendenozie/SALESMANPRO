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
import { resolveAuthorizedCrmScope } from "@/lib/crm/constants";

const createCampaignSchema = z.object({
  scope: z.enum(["PLATFORM", "STORE"]).optional(),
  campaignType: z.enum(["BROADCAST", "SEQUENCE"]).optional(),
  name: z.string().trim().min(1, "Campaign name is required"),
  objective: z.string().optional(),
  channel: z.string().trim().optional(),
  contentSubject: z.string().optional(),
  previewText: z.string().optional(),
  contentBody: z.string().trim().min(1, "Campaign message content is required"),
  headline: z.string().optional(),
  badgeText: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaUrl: z.string().optional(),
  landingPageUrl: z.string().optional(),
  utmCampaign: z.string().optional(),
  audienceFilter: z.any().optional(),
  scheduledAt: z.string().optional().nullable(),
  dailySendLimit: z.number().int().min(1).max(1000).optional(),
  batchSize: z.number().int().min(1).max(200).optional(),
  sendingWindowStart: z.number().int().min(0).max(23).optional(),
  sendingWindowEnd: z.number().int().min(0).max(23).optional(),
  timezone: z.string().optional(),
  sequenceSteps: z.array(z.any()).optional(),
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
      const scopeRes = resolveAuthorizedCrmScope({
        requestedScope: searchParams.get("scope"),
        userRole: context.user?.role,
        companyId,
      });
      if (scopeRes.forbidden) {
        return formatResponse(false, null, "Forbidden", 403);
      }

      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));
      const status = searchParams.get("status");

      const where: any =
        scopeRes.scope === "PLATFORM"
          ? { companyId: scopeRes.effectiveCompanyId, crmScope: "PLATFORM" }
          : { companyId: scopeRes.effectiveCompanyId, crmScope: { not: "PLATFORM" } };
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
          include: {
            sequenceSteps: { orderBy: { stepOrder: "asc" } },
          },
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
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage"] }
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
      if (!parsed.success) {
        return parsed.response;
      }

      const {
        scope,
        campaignType,
        name,
        objective,
        channel,
        contentSubject,
        previewText,
        contentBody,
        headline,
        badgeText,
        ctaLabel,
        ctaUrl,
        landingPageUrl,
        utmCampaign,
        audienceFilter,
        scheduledAt,
        dailySendLimit,
        batchSize,
        sendingWindowStart,
        sendingWindowEnd,
        timezone,
        sequenceSteps,
        autoApprove = false,
      } = parsed.data;

      const scopeRes = resolveAuthorizedCrmScope({
        requestedScope: scope,
        userRole: context.user?.role,
        companyId,
      });
      if (scopeRes.forbidden) {
        return formatResponse(false, null, "Forbidden", 403);
      }

      const campaign = await CampaignService.createCampaign({
        companyId: scopeRes.effectiveCompanyId,
        crmScope: scopeRes.scope,
        campaignType,
        name,
        objective,
        channel: (channel as OutreachChannel) || (scopeRes.scope === "PLATFORM" ? "EMAIL" : "WHATSAPP"),
        contentSubject,
        previewText,
        contentBody,
        headline,
        badgeText,
        ctaLabel,
        ctaUrl,
        landingPageUrl,
        utmCampaign,
        audienceFilter,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        dailySendLimit,
        batchSize,
        sendingWindowStart,
        sendingWindowEnd,
        timezone,
        sequenceSteps,
        ownerUserId: userId,
        approvedBy: autoApprove ? userId : undefined,
      });

      return formatResponse(true, campaign, "Campaign created successfully", 201);
    } catch (error) {
      console.error("[outreach/campaigns] POST Error:", error);
      return formatResponse(false, null, "Failed to create campaign", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage"] }
);
