/**
 * app/api/admin/outreach/campaigns/[id]/route.ts
 *
 * Campaign detail and lifecycle management actions.
 */

import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import prisma from "@/server/db/prismadb";
import { CampaignService } from "@/lib/outreach/campaignService";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;

    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id, companyId: auth.companyId },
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
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to retrieve campaign", 500);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { action } = body; // "approve" | "execute" | "pause" | "resume" | "cancel"

    if (!action) {
      return formatResponse(false, null, "Action is required", 400);
    }

    let result;

    switch (action) {
      case "approve":
        result = await CampaignService.approveCampaign(id, auth.companyId, auth.userId);
        break;

      case "execute":
        // Kick off asynchronous execution in background
        CampaignService.executeCampaign(id, auth.companyId).catch((e) =>
          console.error("[CampaignAPI] Execute error:", e)
        );
        result = { message: "Campaign execution started" };
        break;

      case "pause":
        result = await CampaignService.pauseCampaign(id, auth.companyId);
        break;

      case "resume":
        result = await CampaignService.resumeCampaign(id, auth.companyId);
        break;

      case "cancel":
        result = await CampaignService.cancelCampaign(id, auth.companyId);
        break;

      default:
        return formatResponse(false, null, `Unsupported action: ${action}`, 400);
    }

    return formatResponse(true, result, `Campaign action '${action}' applied successfully`, 200);
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to apply campaign action", 500);
  }
}

