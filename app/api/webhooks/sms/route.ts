/**
 * app/api/webhooks/sms/route.ts
 *
 * Unified Inbound SMS Webhook for SalesmanPro.
 * Handles:
 * 1. Delivery Receipts (DLR) updating OutreachMessageLog and Campaign delivered/failed counters.
 * 2. Inbound MO / Customer Replies logging two-way conversations.
 * 3. Automatic Compliance Opt-Outs (STOP, UNSUBSCRIBE, CANCEL) updating Lead consent status.
 * 4. Real-time store staff alerts via NotificationService.
 */

import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { normalizeKenyanPhoneNumber } from "@/lib/outreach/smsService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
function verifySmsWebhookSecret(req: NextRequest): NextResponse | null {
  const expected = process.env.SMS_WEBHOOK_SECRET;
  if (!expected) {
    if (process.env.NODE_ENV === "production" && process.env.SMS_ALLOW_UNVERIFIED_WEBHOOK !== "true") {
      console.error("[SMS_WEBHOOK_CONFIG_ERROR] SMS_WEBHOOK_SECRET not configured");
      return NextResponse.json({ success: false, error: "Webhook verification unavailable" }, { status: 500 });
    }
    return null;
  }
  const provided =
    req.headers.get("x-sms-secret") ||
    req.nextUrl.searchParams.get("secret") ||
    "";
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

const OPT_OUT_KEYWORDS = new Set([
  "STOP",
  "UNSUBSCRIBE",
  "CANCEL",
  "QUIT",
  "END",
  "OPTOUT",
  "NO",
]);

async function processSmsPayload(params: Record<string, any>) {
  const messageId =
    params.message_id ||
    params.messageId ||
    params.msg_id ||
    params.id ||
    params.msgid;

  const rawStatus =
    params.status ||
    params.delivery_status ||
    params.dlr_status ||
    params.state;

  const rawPhone =
    params.phone ||
    params.mobile ||
    params.msisdn ||
    params.from ||
    params.sender;

  const messageText =
    params.message ||
    params.text ||
    params.body ||
    params.keyword ||
    params.msg;

  const reason =
    params.failure_reason ||
    params.reason ||
    params.error ||
    params.description ||
    params.errorMessage;

  console.log("[SMS_WEBHOOK] Received callback:", {
    messageId,
    rawStatus,
    rawPhone,
    messageText: messageText?.slice?.(0, 30),
  });

  // 1. Process Delivery Status (DLR)
  if (messageId && rawStatus) {
    const statusUpper = String(rawStatus).toUpperCase();
    const isDelivered =
      statusUpper === "DELIVERED" ||
      statusUpper === "SUCCESS" ||
      statusUpper === "DELIVRD";
    const isFailed =
      statusUpper === "FAILED" ||
      statusUpper === "UNDELIVERED" ||
      statusUpper === "REJECTED" ||
      statusUpper === "EXPIRED";

    const targetLog = await prisma.outreachMessageLog.findFirst({
      where: { providerMessageId: String(messageId) },
    });

    if (targetLog) {
      const newStatus = isDelivered ? "DELIVERED" : isFailed ? "FAILED" : "ACCEPTED";

      await prisma.outreachMessageLog.update({
        where: { id: targetLog.id },
        data: {
          status: newStatus,
          deliveredAt: isDelivered ? new Date() : undefined,
          errorMessage: isFailed ? String(reason || "SMS delivery failure") : undefined,
        },
      });

      // Update associated campaign statistics
      if (targetLog.campaignId) {
        if (isDelivered) {
          await prisma.outreachCampaign.update({
            where: { id: targetLog.campaignId },
            data: { deliveredCount: { increment: 1 } },
          });
        } else if (isFailed) {
          await prisma.outreachCampaign.update({
            where: { id: targetLog.campaignId },
            data: { failedCount: { increment: 1 } },
          });
        }
      }
    }
  }

  // 2. Process Inbound SMS / Two-Way MO
  if (rawPhone && messageText) {
    const phone = normalizeKenyanPhoneNumber(String(rawPhone));
    const cleanText = String(messageText).trim();
    const firstWord = cleanText.split(/\s+/)[0]?.toUpperCase() || "";

    // Check if this is an Opt-out / Compliance request
    const isOptOut = OPT_OUT_KEYWORDS.has(firstWord);

    // Look for matching leads with this phone number
    const matchingLeads = await prisma.lead.findMany({
      where: {
        OR: [
          { phone: phone },
          { phone: rawPhone },
          { phone: { endsWith: phone.slice(-9) } },
        ],
      },
      take: 50,
    });

    const companyId = matchingLeads[0]?.companyId;

    if (isOptOut) {
      console.log(`[SMS_WEBHOOK] Opt-out request from ${phone}`);

      // Set consent status to UNSUBSCRIBED across matching leads
      if (matchingLeads.length > 0) {
        await prisma.lead.updateMany({
          where: {
            id: { in: matchingLeads.map((l) => l.id) },
          },
          data: {
            consentStatus: "UNSUBSCRIBED",
            consentUpdatedAt: new Date(),
            notes: `Opted out via SMS keyword '${firstWord}' on ${new Date().toISOString()}`,
          } as any,
        });
      }

      // Record inbound log if company context is known
      if (companyId) {
        await prisma.outreachMessageLog.create({
          data: {
            companyId,
            leadId: matchingLeads[0]?.id || null,
            recipient: phone,
            recipientName: matchingLeads[0]?.name || null,
            channel: "SMS",
            direction: "INBOUND",
            status: "DELIVERED",
            provider: "TEXTSMS",
            contentBody: cleanText,
            deliveredAt: new Date(),
            metadata: { optOut: true, keyword: firstWord },
          },
        });
      }
    } else {
      // Regular customer reply
      if (companyId) {
        // Record inbound message
        await prisma.outreachMessageLog.create({
          data: {
            companyId,
            leadId: matchingLeads[0]?.id || null,
            recipient: phone,
            recipientName: matchingLeads[0]?.name || null,
            channel: "SMS",
            direction: "INBOUND",
            status: "DELIVERED",
            provider: "TEXTSMS",
            contentBody: cleanText,
            deliveredAt: new Date(),
          },
        });

        // Mark the most recent outbound message as REPLIED
        const recentOutbound = await prisma.outreachMessageLog.findFirst({
          where: {
            companyId,
            recipient: { in: [phone, rawPhone] },
            direction: "OUTBOUND",
            channel: "SMS",
          },
          orderBy: { createdAt: "desc" },
        });

        if (recentOutbound) {
          await prisma.outreachMessageLog.update({
            where: { id: recentOutbound.id },
            data: {
              status: "REPLIED",
              repliedAt: new Date(),
            },
          });

          if (recentOutbound.campaignId) {
            await prisma.outreachCampaign.update({
              where: { id: recentOutbound.campaignId },
              data: { replyCount: { increment: 1 } },
            });
          }
        }

        // Notify store staff in real time
        NotificationService.publishEvent({
          title: `SMS Reply: ${matchingLeads[0]?.name || phone}`,
          message: cleanText.slice(0, 100),
          eventType: "CUSTOMER_MESSAGE",
          severity: "INFO",
          companyId,
          actionUrl: `/admin/salesleads?tab=inbox`,
          resourceType: "chat",
          resourceId: matchingLeads[0]?.id || phone,
          recipientPolicy: {
            type: "STORE_STAFF",
          },
          channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
          idempotencyKey: `sms_reply_${phone}_${Date.now()}`,
        }).catch((err) => {
          console.warn("[SMS_WEBHOOK] Notification publish error:", err?.message || err);
        });
      }
    }
  }

  return { success: true };
}

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`sms_webhook:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }
  const authErr = verifySmsWebhookSecret(req);
  if (authErr) return authErr;

  try {
    const url = new URL(req.url);
    const params: Record<string, string> = {};
    url.searchParams.forEach((val, key) => {
      params[key] = val;
    });

    await processSmsPayload(params);
    return new NextResponse("OK", { status: 200, headers: { "Content-Type": "text/plain" } });
  } catch (err: any) {
    console.error("[SMS_WEBHOOK_GET_ERROR]", err);
    return new NextResponse("OK", { status: 200 }); // Always 200 to prevent SMS gateway retries
  }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`sms_webhook:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }
  const authErr = verifySmsWebhookSecret(req);
  if (authErr) return authErr;

  try {
    const contentType = req.headers.get("content-type") || "";
    let params: Record<string, any> = {};

    if (contentType.includes("application/json")) {
      const parsed_params = await parseJsonBody(req, requestPayloadSchema);
      if (!parsed_params.success) return parsed_params.response;
      params = parsed_params.data as any;
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await req.formData();
      formData.forEach((val, key) => {
        params[key] = val.toString();
      });
    } else {
      const text = await req.text();
      try {
        params = JSON.parse(text);
      } catch {
        // Fallback to URL search params
        const url = new URL(req.url);
        url.searchParams.forEach((val, key) => {
          params[key] = val;
        });
      }
    }

    await processSmsPayload(params);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err: any) {
    console.error("[SMS_WEBHOOK_POST_ERROR]", err);
    return NextResponse.json({ success: true }, { status: 200 });
  }
}

