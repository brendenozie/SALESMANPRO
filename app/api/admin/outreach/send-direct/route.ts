/**
 * app/api/admin/outreach/send-direct/route.ts
 *
 * Direct message dispatcher for Email, WhatsApp, and SMS.
 * Requires authenticated store admin session, validates consent, and records durable logs.
 */

import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { OutreachChannel } from "@/lib/outreach/types";

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const body = await req.json().catch(() => ({}));

    const {
      leadId,
      recipient,
      recipientName,
      channel,
      contentSubject,
      contentBody,
      campaignId,
      metadata,
    } = body;

    if (!recipient || !recipient.trim()) {
      return formatResponse(false, null, "Recipient is required", 400);
    }

    if (!contentBody || !contentBody.trim()) {
      return formatResponse(false, null, "Message content is required", 400);
    }

    if (!channel || !["EMAIL", "WHATSAPP", "SMS"].includes(channel)) {
      return formatResponse(false, null, "Valid channel (EMAIL, WHATSAPP, SMS) is required", 400);
    }

    const result = await CommunicationService.sendDirectMessage({
      companyId: auth.companyId,
      leadId,
      recipient: recipient.trim(),
      recipientName,
      channel: channel as OutreachChannel,
      contentSubject,
      contentBody,
      campaignId,
      metadata,
      userId: auth.userId,
    });

    return formatResponse(
      result.success,
      result,
      result.success ? "Message dispatched successfully" : (result.error || "Message delivery failed"),
      result.success ? 200 : 422
    );
  } catch (error: any) {
    console.error("[outreach/send-direct] Error:", error);
    return formatResponse(false, null, error.message || "Communication dispatch failed", 500);
  }
}

