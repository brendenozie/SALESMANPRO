/**
 * app/api/webhooks/email/[provider]/route.ts
 *
 * Public, cryptographically verified webhook endpoint for delivery, bounce,
 * complaint, deferred, open, and click events from:
 * - /api/webhooks/email/resend
 * - /api/webhooks/email/sendgrid
 * - /api/webhooks/email/postmark
 * - /api/webhooks/email/ses (AWS SES via SNS)
 */

import { NextRequest, NextResponse } from "next/server";
import {
  verifyWebhookSignature,
  normalizeWebhookPayload,
  processEmailWebhookEvents,
  WebhookProviderKey,
} from "@/lib/email/webhooks/webhookProcessor";

const PROVIDER_MAP: Record<string, WebhookProviderKey> = {
  resend: "RESEND",
  sendgrid: "SENDGRID",
  postmark: "POSTMARK",
  ses: "AWS_SES",
  aws_ses: "AWS_SES",
};

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  try {
    const { provider: rawProvider } = await context.params;
    const provider = PROVIDER_MAP[(rawProvider || "").toLowerCase()];

    if (!provider) {
      return NextResponse.json(
        { success: false, message: `Unsupported email webhook provider: ${rawProvider}` },
        { status: 400 }
      );
    }

    const rawBody = await req.text();
    const headerRecord: Record<string, string | null> = {};
    req.headers.forEach((value, key) => {
      headerRecord[key.toLowerCase()] = value;
    });

    // 1. Cryptographic Signature Verification
    const sigCheck = verifyWebhookSignature({
      provider,
      rawBody,
      headers: headerRecord,
    });

    if (!sigCheck.valid) {
      console.warn(`[EmailWebhook:${provider}] Rejected unauthorized webhook:`, sigCheck.reason);
      return NextResponse.json(
        { success: false, message: sigCheck.reason || "Invalid webhook signature" },
        { status: 401 }
      );
    }

    let parsedBody: any;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { success: false, message: "Malformed JSON webhook body" },
        { status: 400 }
      );
    }

    // AWS SNS SubscriptionConfirmation handshake logging
    if (provider === "AWS_SES" && parsedBody?.Type === "SubscriptionConfirmation") {
      console.log(
        "[EmailWebhook:AWS_SES] Received SNS SubscriptionConfirmation. SubscribeURL:",
        parsedBody.SubscribeURL
      );
      return NextResponse.json({
        success: true,
        message: "SNS SubscriptionConfirmation acknowledged",
      });
    }

    // 2. Normalize provider payload to canonical email events
    const events = normalizeWebhookPayload(provider, parsedBody);
    if (events.length === 0) {
      return NextResponse.json({
        success: true,
        processed: 0,
        message: "No actionable delivery events in payload",
      });
    }

    // 3. Process idempotently (deduplicate + update delivery logs + auto-suppress + circuit breaker)
    const result = await processEmailWebhookEvents(events);

    return NextResponse.json({
      success: true,
      provider,
      ...result,
    });
  } catch (err: any) {
    console.error("[EmailWebhook] Processing error:", err?.message || err);
    return NextResponse.json(
      { success: false, message: "Internal webhook processing error" },
      { status: 500 }
    );
  }
}
