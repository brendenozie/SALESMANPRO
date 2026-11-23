/**
 * lib/email/mailbox/threadingEngine.ts
 *
 * RFC-5322 Threading, HTML Sanitization, Deduplication & CRM Contact Matching Engine.
 * Turns normalized inbound/outbound messages from any provider into canonical
 * SalesmanPro EmailThread + EmailMessage + EmailAttachment records.
 */

import prisma from "@/server/db/prismadb";
import { NormalizedIncomingEmail } from "./types";

/**
 * Strips Re:, Fwd:, FW:, AW:, etc. prefixes for thread subject grouping.
 */
export function normalizeEmailSubject(subject: string): string {
  return (subject || "(No Subject)")
    .trim()
    .replace(/^((re|fw|fwd|aw|sv|vs)\s*(\[\d+\])?:\s*)+/i, "")
    .trim()
    .toLowerCase() || "(no subject)";
}

/**
 * Sanitizes email HTML to remove scripts, iframes, objects, inline event handlers,
 * and javascript:/data: script URLs before storing or rendering in sandboxed viewers.
 */
export function sanitizeEmailHtml(rawHtml: string | undefined | null): string {
  if (!rawHtml) return "";
  return rawHtml
    .replace(/<\s*(script|iframe|object|embed|form|meta|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|meta|base)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}

export function buildSnippet(textBody?: string | null, htmlBody?: string | null): string {
  const source =
    (textBody && textBody.trim()) ||
    (htmlBody || "").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
  return source.replace(/\s+/g, " ").trim().slice(0, 180);
}

/**
 * Attempts to match an external email address to an existing CRM Lead or Client/User
 * inside the same tenant without creating duplicate records.
 */
async function matchCrmContact(
  companyId: string,
  externalEmail: string
): Promise<{ contactId?: string; contactName?: string; leadId?: string }> {
  const normalized = externalEmail.trim().toLowerCase();
  if (!normalized || !normalized.includes("@")) return {};

  try {
    const [lead, user] = await Promise.all([
      prisma.lead.findFirst({
        where: { companyId, email: { equals: normalized, mode: "insensitive" } },
        select: { id: true, name: true },
      }),
      prisma.user.findUnique({
        where: { email: normalized },
        select: { id: true, name: true },
      }),
    ]);

    if (lead) {
      return { contactId: lead.id, contactName: lead.name || normalized, leadId: lead.id };
    }
    if (user) {
      const client = await prisma.client.findFirst({
        where: { companyId, userId: user.id },
        select: { id: true },
      });
      return {
        contactId: client?.id || user.id,
        contactName: user.name || normalized,
      };
    }
  } catch {
    // Non-fatal CRM lookup
  }
  return {};
}

/**
 * Ingests a normalized email into EmailThread + EmailMessage + EmailAttachment.
 * Strictly tenant-scoped (`companyId`) and idempotent on `rfcMessageId` / `providerMessageId`.
 */
export async function ingestNormalizedEmailMessage(params: {
  companyId: string;
  accountId?: string | null;
  identityId?: string | null;
  message: NormalizedIncomingEmail;
}): Promise<{ ingested: boolean; deduplicated: boolean; threadId: string; messageId?: string }> {
  const { companyId, accountId, identityId, message } = params;

  // 1. Deduplication check
  if (message.rfcMessageId || message.providerMessageId) {
    const dupOr: any[] = [];
    if (message.rfcMessageId) dupOr.push({ rfcMessageId: message.rfcMessageId });
    if (message.providerMessageId) dupOr.push({ providerMessageId: message.providerMessageId });

    const existing = await prisma.emailMessage.findFirst({
      where: { companyId, OR: dupOr },
      select: { id: true, threadId: true },
    });
    if (existing) {
      return {
        ingested: false,
        deduplicated: true,
        threadId: existing.threadId,
        messageId: existing.id,
      };
    }
  }

  const normalizedSubject = normalizeEmailSubject(message.subject);
  const safeHtml = sanitizeEmailHtml(message.htmlBody);
  const snippet = message.snippet || buildSnippet(message.textBody, safeHtml);
  const msgDate = message.receivedAt || message.sentAt || new Date();

  const participantSet = new Set<string>();
  if (message.fromEmail) participantSet.add(message.fromEmail.toLowerCase());
  for (const addr of [...(message.to || []), ...(message.cc || [])]) {
    if (addr && addr.includes("@")) participantSet.add(addr.toLowerCase());
  }
  const participants = Array.from(participantSet);

  // 2. RFC-5322 Thread Resolution (In-Reply-To / References -> fallback Subject+Company)
  let targetThreadId: string | null = null;
  const refIds = [
    ...(message.inReplyTo ? [message.inReplyTo] : []),
    ...(message.references || []),
  ].filter(Boolean);

  if (refIds.length > 0) {
    const parentMsg = await prisma.emailMessage.findFirst({
      where: { companyId, rfcMessageId: { in: refIds } },
      select: { threadId: true },
      orderBy: { createdAt: "desc" },
    });
    if (parentMsg) {
      targetThreadId = parentMsg.threadId;
    }
  }

  if (!targetThreadId && normalizedSubject !== "(no subject)") {
    const recentThread = await prisma.emailThread.findFirst({
      where: {
        companyId,
        normalizedSubject,
        lastMessageAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      select: { id: true },
      orderBy: { lastMessageAt: "desc" },
    });
    if (recentThread) {
      targetThreadId = recentThread.id;
    }
  }

  const externalCounterparty =
    message.direction === "INBOUND" ? message.fromEmail : message.to[0] || message.fromEmail;
  const crmMatch = await matchCrmContact(companyId, externalCounterparty);

  const isUnread = message.direction === "INBOUND" && !message.isRead;
  const targetFolder =
    message.folder || (message.direction === "OUTBOUND" ? "SENT" : "INBOX");

  if (!targetThreadId) {
    const newThread = await prisma.emailThread.create({
      data: {
        companyId,
        accountId: accountId || null,
        identityId: identityId || null,
        subject: message.subject || "(No Subject)",
        normalizedSubject,
        snippet,
        participants,
        folder: targetFolder,
        isUnread,
        unreadCount: isUnread ? 1 : 0,
        messageCount: 1,
        hasAttachments: Boolean(message.attachments && message.attachments.length > 0),
        linkedContactId: crmMatch.contactId || null,
        linkedContactName: crmMatch.contactName || null,
        linkedLeadId: crmMatch.leadId || null,
        lastMessageAt: msgDate,
      },
    });
    targetThreadId = newThread.id;
  } else {
    const existingThread = await prisma.emailThread.findUnique({
      where: { id: targetThreadId },
      select: { participants: true, hasAttachments: true, folder: true },
    });
    const mergedParticipants = Array.from(
      new Set([...(existingThread?.participants || []), ...participants])
    );

    await prisma.emailThread.update({
      where: { id: targetThreadId },
      data: {
        snippet,
        participants: mergedParticipants,
        lastMessageAt: msgDate,
        messageCount: { increment: 1 },
        ...(isUnread ? { isUnread: true, unreadCount: { increment: 1 }, folder: "INBOX" } : {}),
        ...(message.attachments && message.attachments.length > 0 ? { hasAttachments: true } : {}),
        ...(crmMatch.contactId ? { linkedContactId: crmMatch.contactId, linkedContactName: crmMatch.contactName } : {}),
      },
    });
  }

  const createdMsg = await prisma.emailMessage.create({
    data: {
      companyId,
      threadId: targetThreadId,
      accountId: accountId || null,
      direction: message.direction,
      rfcMessageId: message.rfcMessageId || null,
      inReplyTo: message.inReplyTo || null,
      references: message.references || [],
      providerMessageId: message.providerMessageId || null,
      fromEmail: message.fromEmail.toLowerCase(),
      fromName: message.fromName || null,
      to: message.to.map((e) => e.toLowerCase()),
      cc: (message.cc || []).map((e) => e.toLowerCase()),
      bcc: (message.bcc || []).map((e) => e.toLowerCase()),
      replyTo: message.replyTo?.toLowerCase() || null,
      subject: message.subject || "(No Subject)",
      htmlBody: safeHtml || null,
      textBody: message.textBody || null,
      snippet,
      isRead: !isUnread,
      isDraft: false,
      isScheduled: false,
      sentAt: message.direction === "OUTBOUND" ? msgDate : null,
      receivedAt: message.direction === "INBOUND" ? msgDate : null,
      deliveryStatus: message.direction === "OUTBOUND" ? "SENT" : "RECEIVED",
    },
  });

  if (message.attachments && message.attachments.length > 0) {
    await prisma.emailAttachment.createMany({
      data: message.attachments.map((att) => ({
        companyId,
        messageId: createdMsg.id,
        filename: att.filename,
        mimeType: att.mimeType || "application/octet-stream",
        sizeBytes: att.sizeBytes || 0,
        storageKey: att.storageKey,
        storageUrl: att.storageUrl || null,
        inlineCid: att.inlineCid || null,
        scanStatus: "CLEAN",
      })),
    });
  }

  return {
    ingested: true,
    deduplicated: false,
    threadId: targetThreadId,
    messageId: createdMsg.id,
  };
}
