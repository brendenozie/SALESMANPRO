/**
 * app/api/admin/outreach/campaigns/route.ts
 *
 * Multi-channel campaigns API endpoint.
 * Supports listing campaigns and creating new campaigns.
 */

import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import prisma from "@/server/db/prismadb";
import { CampaignService } from "@/lib/outreach/campaignService";
import { OutreachChannel } from "@/lib/outreach/types";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "10", 10);
    const status = searchParams.get("status");

    const where: any = { companyId: auth.companyId };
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
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to retrieve campaigns", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const body = await req.json().catch(() => ({}));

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
    } = body;

    if (!name || !name.trim()) {
      return formatResponse(false, null, "Campaign name is required", 400);
    }

    if (!contentBody || !contentBody.trim()) {
      return formatResponse(false, null, "Campaign message content is required", 400);
    }

    const campaign = await CampaignService.createCampaign({
      companyId: auth.companyId,
      name: name.trim(),
      objective,
      channel: (channel as OutreachChannel) || "WHATSAPP",
      contentSubject,
      contentBody: contentBody.trim(),
      headline,
      badgeText,
      ctaLabel,
      ctaUrl,
      audienceFilter,
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      approvedBy: autoApprove ? auth.userId : undefined,
    });

    return formatResponse(true, campaign, "Campaign created successfully", 201);
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to create campaign", 500);
  }
}

