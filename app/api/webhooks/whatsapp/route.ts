/**
 * app/api/webhooks/whatsapp/route.ts
 *
 * Meta WhatsApp Cloud API Webhook.
 * GET challenge verification and fast POST ingestion via BullMQ.
 */

import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import {
  getMetaVerifyToken,
  normalizeMetaMessage,
  parseMetaWebhook,
  verifyMetaWebhookSignature,
} from "@/lib/whatsapp/webhook";
import { whatsappRepository } from "@/lib/whatsapp/repository";
import { enqueueWhatsAppEvent } from "@/lib/whatsapp/queue/queue";
import { decryptWhatsAppAppSecret } from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { NotificationService } from "@/lib/notifications/notificationService";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

function createCorrelationId() {
  return crypto.randomUUID();
}

function allowUnsignedWebhooks() {
  return process.env.WHATSAPP_ALLOW_UNSIGNED_WEBHOOK === "true";
}

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");

  if (mode !== "subscribe" || !token || !challenge) {
    return new NextResponse("Invalid verification request.", { status: 400 });
  }

  try {
    const expected = getMetaVerifyToken();
    const tokenBuffer = Buffer.from(token, "utf8");
    const expectedBuffer = Buffer.from(expected, "utf8");

    if (tokenBuffer.length !== expectedBuffer.length) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    const valid = crypto.timingSafeEqual(tokenBuffer, expectedBuffer);
    if (!valid) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  } catch (error) {
    console.error("[WHATSAPP_WEBHOOK_VERIFY_ERROR]", error);
    return new NextResponse("Webhook verification unavailable.", { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const correlationId = createCorrelationId();
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  let payload: ReturnType<typeof parseMetaWebhook>;
  try {
    payload = parseMetaWebhook(JSON.parse(rawBody));
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload." },
      { status: 400 },
    );
  }

  if (payload.object !== "whatsapp_business_account") {
    return NextResponse.json(
      { success: false, error: "Unsupported webhook object." },
      { status: 400 },
    );
  }

  try {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        const phoneNumberId = value?.metadata?.phone_number_id;

        if (!phoneNumberId) continue;

        const account = await whatsappRepository.findAccountByPhoneNumberId(phoneNumberId);
        if (!account || !account.isActive) {
          console.warn("[WHATSAPP_UNKNOWN_ACCOUNT]", { phoneNumberId, correlationId });
          continue;
        }

        const appSecret = decryptWhatsAppAppSecret(account);
        if (appSecret) {
          const valid = verifyMetaWebhookSignature(rawBody, signature, appSecret);
          if (!valid) {
            console.error("[WHATSAPP_INVALID_SIGNATURE]", {
              accountId: account.id,
              companyId: account.companyId,
              correlationId,
            });
            return NextResponse.json({ success: false, error: "Invalid signature." }, { status: 401 });
          }
        } else if (!allowUnsignedWebhooks()) {
          console.error("[WHATSAPP_MISSING_APP_SECRET]", {
            accountId: account.id,
            correlationId,
          });
          return NextResponse.json({ success: false, error: "Invalid signature." }, { status: 401 });
        }

        await whatsappRepository.touchAccount(account.id);

        await whatsappRepository.persistWebhookEvent({
          companyId: account.companyId,
          accountId: account.id,
          eventId: entry.id ?? value?.messages?.[0]?.id ?? undefined,
          eventType: change.field ?? "whatsapp",
          correlationId,
          payload: value,
        });

        for (const metaMessage of value?.messages ?? []) {
          const contactInfo = value.contacts?.find((c) => c.wa_id === metaMessage.from);

          const normalized = normalizeMetaMessage({
            companyId: account.companyId,
            accountId: account.id,
            phoneNumberId,
            contactName: contactInfo?.profile?.name,
            message: metaMessage,
          });

          if (!normalized) continue;

          const businessPhone = normalizePhoneNumber(account.phoneNumber);
          if (businessPhone && normalized.phoneNumber === businessPhone) {
            continue;
          }

          const contact = await whatsappRepository.findOrCreateContact({
            companyId: account.companyId,
            accountId: account.id,
            waId: normalized.waId,
            phoneNumber: normalized.phoneNumber,
            profileName: normalized.displayName,
          });

          const conversation = await whatsappRepository.findOrCreateConversation({
            companyId: account.companyId,
            accountId: account.id,
            contactId: contact.id,
            waId: normalized.waId,
            phoneNumber: normalized.phoneNumber,
            customerName: normalized.displayName,
          });

          const persisted = await whatsappRepository.persistInboundMessage({
            companyId: account.companyId,
            accountId: account.id,
            contactId: contact.id,
            conversationId: conversation.id,
            message: normalized,
          });

          if (persisted.duplicate) {
            continue;
          }

          await enqueueWhatsAppEvent({
            accountId: account.id,
            companyId: account.companyId,
            contactId: contact.id,
            conversationId: conversation.id,
            messageId: persisted.message.id,
            correlationId,
          });

          // Dispatch real-time customer inquiry alert across Web, Android, and Desktop
          NotificationService.publishEvent({
            title: `New Message: ${normalized.displayName || normalized.phoneNumber}`,
            message: normalized.body?.slice(0, 100) || "Customer sent a WhatsApp message / attachment.",
            eventType: "CUSTOMER_MESSAGE",
            severity: "INFO",
            companyId: account.companyId,
            actionUrl: `/admin/whatsapp?conversationId=${conversation.id}`,
            resourceType: "chat",
            resourceId: conversation.id,
            recipientPolicy: {
              type: "STORE_STAFF",
            },
            channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
            idempotencyKey: `wa_msg_${persisted.message.id}`,
          }).catch((err) => {
            console.warn("[whatsappWebhook] Customer message notification error:", err?.message || err);
          });

          // Track outreach reply attribution if this customer received an outreach message
          try {
            const recentOutreach = await prisma.outreachMessageLog.findFirst({
              where: {
                companyId: account.companyId,
                recipient: { contains: normalized.phoneNumber.slice(-9) },
                direction: "OUTBOUND",
                channel: "WHATSAPP",
              },
              orderBy: { createdAt: "desc" },
            });

            if (recentOutreach && !recentOutreach.repliedAt) {
              await prisma.outreachMessageLog.update({
                where: { id: recentOutreach.id },
                data: { status: "REPLIED", repliedAt: new Date() },
              });

              if (recentOutreach.campaignId) {
                await prisma.outreachCampaign.update({
                  where: { id: recentOutreach.campaignId },
                  data: { replyCount: { increment: 1 } },
                });
              }
            }
          } catch (err: any) {
            console.warn("[whatsappWebhook] Outreach reply tracking notice:", err?.message);
          }
        }

        for (const status of value?.statuses ?? []) {
          if (!status.id || !status.status) continue;

          const mappedStatus =
            status.status === "sent"
              ? "SENT"
              : status.status === "delivered"
                ? "DELIVERED"
                : status.status === "read"
                  ? "READ"
                  : status.status === "failed"
                    ? "FAILED"
                    : null;

          if (!mappedStatus) continue;

          const error = status.errors?.[0];
          await whatsappRepository.updateMessageStatus({
            whatsappMessageId: status.id,
            status: mappedStatus,
            errorCode: error?.code ? String(error.code) : null,
            errorMessage: error?.message ?? error?.title ?? null,
          });

          // Sync status with OutreachMessageLog and campaign counters
          try {
            const outreachLog = await prisma.outreachMessageLog.findFirst({
              where: { providerMessageId: status.id },
            });

            if (outreachLog) {
              await prisma.outreachMessageLog.update({
                where: { id: outreachLog.id },
                data: {
                  status: mappedStatus as any,
                  deliveredAt: mappedStatus === "DELIVERED" || mappedStatus === "READ" ? new Date() : undefined,
                  readAt: mappedStatus === "READ" ? new Date() : undefined,
                  errorMessage: error?.message ?? error?.title ?? undefined,
                },
              });

              if (outreachLog.campaignId) {
                if (mappedStatus === "DELIVERED") {
                  await prisma.outreachCampaign.update({
                    where: { id: outreachLog.campaignId },
                    data: { deliveredCount: { increment: 1 } },
                  });
                } else if (mappedStatus === "FAILED") {
                  await prisma.outreachCampaign.update({
                    where: { id: outreachLog.campaignId },
                    data: { failedCount: { increment: 1 } },
                  });
                }
              }
            }
          } catch (err: any) {
            console.warn("[whatsappWebhook] Outreach status sync notice:", err?.message);
          }
        }
      }
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("[WHATSAPP_WEBHOOK_PROCESSING_ERROR]", {
      error,
      correlationId,
    });
    return NextResponse.json({ success: true }, { status: 200 });
  }
}
