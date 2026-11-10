/**
 * app/api/admin/outreach/inbox/route.ts
 *
 * Unified Cross-Channel Communication Inbox API.
 * Provides unified queries across Email, WhatsApp, and SMS messages,
 * supports staff replies, and marks messages as reviewed.
 */

import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { CommunicationService } from "@/lib/outreach/communicationService";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const { searchParams } = new URL(req.url);

    const channel = searchParams.get("channel") || "ALL";
    const status = searchParams.get("status") || "ALL";
    const search = searchParams.get("search") || undefined;
    const leadId = searchParams.get("leadId") || undefined;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "25", 10);

    const data = await CommunicationService.getHistory({
      companyId: auth.companyId,
      channel,
      status,
      search,
      leadId,
      page,
      limit,
    });

    return formatResponse(true, data, "Inbox messages retrieved successfully", 200);
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to retrieve inbox messages", 500);
  }
}

