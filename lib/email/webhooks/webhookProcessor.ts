/**
 * lib/email/webhooks/webhookProcessor.ts
 *
 * Provider-independent webhook signature verification, event normalization,
 * deduplication (EmailWebhookEvent), delivery lifecycle updates, automatic
 * suppression recording, and tenant reputation circuit-breaker triggering.
 */

import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import {
  recordSuppression,
  evaluateTenantReputationCircuitBreaker,
} from "../suppressionAndQuota";

export type WebhookProviderKey = "RESEND" | "SENDGRID" | "POSTMARK" | "AWS_SES";

export type CanonicalEmailEventType =
  | "DELIVERED"
  | "BOUNCED"
  | "COMPLAINED"
  | "DEFERRED"
  | "OPENED"
  | "CLICKED";

export interface NormalizedEmailWebhookEvent {
  provider: WebhookProviderKey;
  externalEventId: string;
  eventType: CanonicalEmailEventType;
  providerMessageId?: string;
  recipient?: string;
  bounceType?: "HARD" | "SOFT" | "TRANSIENT";
  error?: string;
  timestamp?: Date;
  rawPayload: any;
}

/**
 * Verifies provider webhook signatures using timing-safe HMAC / token checks.
 */
export function verifyWebhookSignature(params: {
  provider: WebhookProviderKey;
  rawBody: string;
  headers: Record<string, string | null>;
}): { valid: boolean; reason?: string } {
  const { provider, rawBody, headers } = params;

  const getHeader = (name: string) => {
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower && v) return v;
    }
    return null;
  };

  if (provider === "RESEND") {
    const secret = process.env.RESEND_WEBHOOK_SECRET;
    if (!secret) {
      return { valid: false, reason: "RESEND_WEBHOOK_SECRET is not configured" };
    }
    const svixId = getHeader("svix-id");
    const svixTimestamp = getHeader("svix-timestamp");
    const svixSignature = getHeader("svix-signature");
    if (!svixId || !svixTimestamp || !svixSignature) {
      return { valid: false, reason: "Missing Svix signature headers" };
    }
    // Replay protection: 5 minute window
    const ts = parseInt(svixTimestamp, 10);
    if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
      return { valid: false, reason: "Webhook timestamp outside 5-minute replay window" };
    }
    const rawSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
    const keyBytes = Buffer.from(rawSecret, "base64");
    const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
    const expectedSig = crypto
      .createHmac("sha256", keyBytes)
      .update(signedContent, "utf8")
      .digest("base64");

    const signatures = svixSignature.split(" ").map((s) => s.replace(/^v\d+,/, ""));
    const matched = signatures.some((sig) => {
      try {
        const a = Buffer.from(sig, "utf8");
        const b = Buffer.from(expectedSig, "utf8");
        return a.length === b.length && crypto.timingSafeEqual(a, b);
      } catch {
        return false;
      }
    });
    return matched ? { valid: true } : { valid: false, reason: "Invalid Svix HMAC signature" };
  }

  if (provider === "POSTMARK") {
    const secret = process.env.POSTMARK_WEBHOOK_SECRET;
    if (!secret) {
      return { valid: false, reason: "POSTMARK_WEBHOOK_SECRET is not configured" };
    }
    const token = getHeader("x-postmark-webhook-token") || getHeader("x-webhook-secret");
    if (!token) return { valid: false, reason: "Missing Postmark webhook token header" };
    const a = Buffer.from(token, "utf8");
    const b = Buffer.from(secret, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b)
      ? { valid: true }
      : { valid: false, reason: "Invalid Postmark webhook secret" };
  }

  if (provider === "SENDGRID") {
    const secret = process.env.SENDGRID_WEBHOOK_SECRET;
    if (!secret) {
      return { valid: false, reason: "SENDGRID_WEBHOOK_SECRET is not configured" };
    }
    const sig = getHeader("x-twilio-email-event-webhook-signature") || getHeader("x-webhook-secret");
    if (!sig) return { valid: false, reason: "Missing SendGrid webhook signature header" };
    // Support shared secret header or HMAC-SHA256
    const expectedHmac = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
    const matchesHmac = sig.length === expectedHmac.length &&
      crypto.timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expectedHmac, "utf8"));
    const matchesToken = sig.length === secret.length &&
      crypto.timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(secret, "utf8"));
    return matchesHmac || matchesToken
      ? { valid: true }
      : { valid: false, reason: "Invalid SendGrid webhook signature" };
  }

  if (provider === "AWS_SES") {
    const expectedTopicArn = process.env.AWS_SES_SNS_TOPIC_ARN;
    const sharedSecret = process.env.AWS_SES_WEBHOOK_SECRET;
    const token = getHeader("x-webhook-secret");
    if (sharedSecret) {
      if (!token) return { valid: false, reason: "Missing AWS SES webhook secret header" };
      const a = Buffer.from(token, "utf8");
      const b = Buffer.from(sharedSecret, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { valid: false, reason: "Invalid AWS SES webhook secret" };
      }
      return { valid: true };
    }
    if (expectedTopicArn) {
      const topicHeader = getHeader("x-amz-sns-topic-arn");
      if (topicHeader !== expectedTopicArn) {
        return { valid: false, reason: "SNS Topic ARN mismatch" };
      }
      return { valid: true };
    }
    return { valid: false, reason: "AWS_SES_WEBHOOK_SECRET or AWS_SES_SNS_TOPIC_ARN not configured" };
  }

  return { valid: false, reason: `Unsupported provider: ${provider}` };
}

/**
 * Normalizes provider-specific payloads into canonical SalesmanPro email events.
 */
export function normalizeWebhookPayload(
  provider: WebhookProviderKey,
  body: any
): NormalizedEmailWebhookEvent[] {
  const events: NormalizedEmailWebhookEvent[] = [];

  if (provider === "RESEND" && body?.type) {
    const typeMap: Record<string, CanonicalEmailEventType> = {
      "email.delivered": "DELIVERED",
      "email.bounced": "BOUNCED",
      "email.complained": "COMPLAINED",
      "email.delivery_delayed": "DEFERRED",
      "email.opened": "OPENED",
      "email.clicked": "CLICKED",
    };
    const mapped = typeMap[body.type];
    if (mapped) {
      const data = body.data || {};
      const recipients: string[] = Array.isArray(data.to) ? data.to : data.to ? [data.to] : [];
      events.push({
        provider: "RESEND",
        externalEventId: `${body.type}_${data.email_id || Date.now()}_${body.created_at || ""}`,
        eventType: mapped,
        providerMessageId: data.email_id,
        recipient: recipients[0]?.toLowerCase(),
        bounceType: mapped === "BOUNCED" ? "HARD" : undefined,
        error: data.bounce?.message || undefined,
        timestamp: body.created_at ? new Date(body.created_at) : new Date(),
        rawPayload: body,
      });
    }
  } else if (provider === "POSTMARK" && body?.RecordType) {
    const map: Record<string, CanonicalEmailEventType> = {
      Delivery: "DELIVERED",
      Bounce: "BOUNCED",
      SpamComplaint: "COMPLAINED",
      Open: "OPENED",
      Click: "CLICKED",
    };
    const mapped = map[body.RecordType];
    if (mapped) {
      events.push({
        provider: "POSTMARK",
        externalEventId: `pm_${body.RecordType}_${body.ID || body.MessageID || Date.now()}`,
        eventType: mapped,
        providerMessageId: body.MessageID,
        recipient: (body.Recipient || body.Email || "").toLowerCase() || undefined,
        bounceType:
          mapped === "BOUNCED"
            ? body.TypeCode === 1 || body.HardBounce !== false
              ? "HARD"
              : "SOFT"
            : undefined,
        error: body.Description || body.Details || undefined,
        timestamp: new Date(),
        rawPayload: body,
      });
    }
  } else if (provider === "SENDGRID") {
    const list = Array.isArray(body) ? body : [body];
    const map: Record<string, CanonicalEmailEventType> = {
      delivered: "DELIVERED",
      bounce: "BOUNCED",
      dropped: "BOUNCED",
      spamreport: "COMPLAINED",
      deferred: "DEFERRED",
      open: "OPENED",
      click: "CLICKED",
    };
    for (const item of list) {
      const mapped = map[item?.event];
      if (!mapped) continue;
      events.push({
        provider: "SENDGRID",
        externalEventId: item.sg_event_id || `sg_${item.event}_${item.sg_message_id || Date.now()}`,
        eventType: mapped,
        providerMessageId: item.sg_message_id?.split(".")[0],
        recipient: item.email?.toLowerCase(),
        bounceType: mapped === "BOUNCED" ? (item.type === "blocked" ? "SOFT" : "HARD") : undefined,
        error: item.reason || undefined,
        timestamp: item.timestamp ? new Date(item.timestamp * 1000) : new Date(),
        rawPayload: item,
      });
    }
  } else if (provider === "AWS_SES") {
    // Handle SNS envelope wrapping SES notification JSON
    const msg = typeof body?.Message === "string" ? JSON.parse(body.Message) : body;
    const notifType = msg?.notificationType || msg?.eventType;
    const mail = msg?.mail || {};
    const msgId = mail.messageId;

    if (notifType === "Delivery") {
      const recipients: string[] = msg.delivery?.recipients || mail.destination || [];
      for (const r of recipients) {
        events.push({
          provider: "AWS_SES",
          externalEventId: `ses_del_${msgId}_${r}`,
          eventType: "DELIVERED",
          providerMessageId: msgId,
          recipient: r.toLowerCase(),
          timestamp: new Date(),
          rawPayload: msg,
        });
      }
    } else if (notifType === "Bounce") {
      const isHard = msg.bounce?.bounceType === "Permanent";
      const bounced = msg.bounce?.bouncedRecipients || [];
      for (const b of bounced) {
        events.push({
          provider: "AWS_SES",
          externalEventId: `ses_bnc_${msgId}_${b.emailAddress}`,
          eventType: "BOUNCED",
          providerMessageId: msgId,
          recipient: b.emailAddress?.toLowerCase(),
          bounceType: isHard ? "HARD" : "SOFT",
          error: b.diagnosticCode || msg.bounce?.bounceSubType,
          timestamp: new Date(),
          rawPayload: msg,
        });
      }
    } else if (notifType === "Complaint") {
      const complained = msg.complaint?.complainedRecipients || [];
      for (const c of complained) {
        events.push({
          provider: "AWS_SES",
          externalEventId: `ses_cmp_${msgId}_${c.emailAddress}`,
          eventType: "COMPLAINED",
          providerMessageId: msgId,
          recipient: c.emailAddress?.toLowerCase(),
          error: msg.complaint?.complaintFeedbackType || "Spam complaint",
          timestamp: new Date(),
          rawPayload: msg,
        });
      }
    }
  }

  return events;
}

/**
 * Processes normalized events idempotently:
 * 1. Deduplicates via EmailWebhookEvent unique index
 * 2. Updates EmailDeliveryLog lifecycle status & timestamps
 * 3. Records global suppression on HARD_BOUNCE or COMPLAINT
 * 4. Evaluates tenant reputation circuit breaker
 */
export async function processEmailWebhookEvents(
  events: NormalizedEmailWebhookEvent[]
): Promise<{ processed: number; deduplicated: number; suppressed: number; circuitBreakersTriggered: number }> {
  let processed = 0;
  let deduplicated = 0;
  let suppressed = 0;
  let circuitBreakersTriggered = 0;

  for (const ev of events) {
    try {
      await prisma.emailWebhookEvent.create({
        data: {
          provider: ev.provider,
          externalEventId: ev.externalEventId,
          eventType: ev.eventType,
          recipient: ev.recipient || null,
          providerMessageId: ev.providerMessageId || null,
          payload: ev.rawPayload,
          processedAt: new Date(),
        },
      });
    } catch (err: any) {
      // Unique constraint violation -> already processed
      if (err?.code === "P2002") {
        deduplicated++;
        continue;
      }
      throw err;
    }

    processed++;

    // Find matching delivery log
    let matchedCompanyId: string | null = null;
    if (ev.providerMessageId) {
      const log = await prisma.emailDeliveryLog.findFirst({
        where: { providerMessageId: ev.providerMessageId },
        select: { id: true, companyId: true },
      });

      if (log) {
        matchedCompanyId = log.companyId;
        const updateData: Record<string, any> = {};
        if (ev.eventType === "DELIVERED") {
          updateData.status = "DELIVERED";
          updateData.deliveredAt = ev.timestamp || new Date();
        } else if (ev.eventType === "BOUNCED") {
          updateData.status = "BOUNCED";
          updateData.bouncedAt = ev.timestamp || new Date();
          updateData.bounceType = ev.bounceType || "HARD";
          if (ev.error) updateData.error = ev.error;
        } else if (ev.eventType === "COMPLAINED") {
          updateData.status = "COMPLAINED";
          updateData.complainedAt = ev.timestamp || new Date();
          if (ev.error) updateData.error = ev.error;
        } else if (ev.eventType === "DEFERRED") {
          updateData.status = "DEFERRED";
        } else if (ev.eventType === "OPENED") {
          updateData.openedAt = ev.timestamp || new Date();
        } else if (ev.eventType === "CLICKED") {
          updateData.clickedAt = ev.timestamp || new Date();
        }

        if (Object.keys(updateData).length > 0) {
          await prisma.emailDeliveryLog.update({
            where: { id: log.id },
            data: updateData,
          });
        }
      }
    }

    // Auto-suppress hard bounces and spam complaints
    if (
      ev.recipient &&
      ((ev.eventType === "BOUNCED" && ev.bounceType === "HARD") ||
        ev.eventType === "COMPLAINED")
    ) {
      await recordSuppression({
        email: ev.recipient,
        companyId: matchedCompanyId,
        reason: ev.eventType === "COMPLAINED" ? "COMPLAINT" : "HARD_BOUNCE",
        source: `${ev.provider}_WEBHOOK`,
        providerEventId: ev.externalEventId,
        notes: ev.error,
      });
      suppressed++;

      if (matchedCompanyId) {
        const cb = await evaluateTenantReputationCircuitBreaker(matchedCompanyId);
        if (cb.triggered) {
          circuitBreakersTriggered++;
        }
      }
    }
  }

  return { processed, deduplicated, suppressed, circuitBreakersTriggered };
}
