/**
 * lib/email/mailbox/mailboxSyncService.ts
 *
 * Orchestrates provider-independent mailbox synchronization and unified inbox sending
 * across Gmail OAuth, Microsoft 365 OAuth, Generic IMAP/SMTP, and SalesmanPro EmailService.
 */

import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { decryptEmailSecret, encryptEmailSecret } from "../security";
import { EmailService } from "../emailService";
import { SmtpProvider } from "../providers/SmtpProvider";
import { EmailAttachmentInput, EmailPayload } from "../types";
import { fetchRecentImapMessages } from "./imapClient";
import {
  fetchGmailMessages,
  fetchMsGraphMessages,
  refreshOAuthAccessToken,
  sendViaGmailOAuth,
  sendViaMsGraphOAuth,
} from "./oauthProviders";
import {
  buildSnippet,
  ingestNormalizedEmailMessage,
  normalizeEmailSubject,
  sanitizeEmailHtml,
} from "./threadingEngine";
import { MailboxSyncResult } from "./types";

async function getValidOAuthAccessToken(account: any): Promise<string> {
  let accessToken = decryptEmailSecret({
    value: account.accessTokenEncrypted,
    iv: account.accessTokenIv,
    tag: account.accessTokenTag,
  });

  const needsRefresh =
    !accessToken ||
    (account.tokenExpiresAt && new Date(account.tokenExpiresAt).getTime() < Date.now() + 60_000);

  if (needsRefresh) {
    const refreshToken = decryptEmailSecret({
      value: account.refreshTokenEncrypted,
      iv: account.refreshTokenIv,
      tag: account.refreshTokenTag,
    });
    if (!refreshToken) {
      throw new Error("OAuth access token expired and no refresh token is available. Please reconnect account.");
    }

    const refreshed = await refreshOAuthAccessToken({
      provider: account.provider,
      refreshToken,
    });

    const encAccess = encryptEmailSecret(refreshed.accessToken);
    const updateData: Record<string, any> = {
      accessTokenEncrypted: encAccess.value,
      accessTokenIv: encAccess.iv,
      accessTokenTag: encAccess.tag,
      tokenExpiresAt: refreshed.expiresAt,
    };

    if (refreshed.refreshToken) {
      const encRefresh = encryptEmailSecret(refreshed.refreshToken);
      updateData.refreshTokenEncrypted = encRefresh.value;
      updateData.refreshTokenIv = encRefresh.iv;
      updateData.refreshTokenTag = encRefresh.tag;
    }

    await prisma.emailAccount.update({
      where: { id: account.id },
      data: updateData,
    });

    accessToken = refreshed.accessToken;
  }

  return accessToken!;
}

/**
 * Synchronizes recent messages from a connected business mailbox into EmailThread & EmailMessage.
 */
export async function syncEmailAccount(
  accountId: string,
  companyId: string
): Promise<MailboxSyncResult> {
  const account = await prisma.emailAccount.findFirst({
    where: { id: accountId, companyId, enabled: true },
  });

  if (!account) {
    return {
      success: false,
      accountId,
      fetched: 0,
      ingested: 0,
      skippedDuplicates: 0,
      error: "Email account not found or disabled",
    };
  }

  await prisma.emailAccount.update({
    where: { id: account.id },
    data: { syncStatus: "SYNCING", lastError: null },
  });

  try {
    let fetchedMessages: any[] = [];
    let nextCursor: string | null = account.syncCursor || null;

    if (account.provider === "GMAIL_OAUTH") {
      const token = await getValidOAuthAccessToken(account);
      const res = await fetchGmailMessages(token, 25);
      fetchedMessages = res.messages;
      nextCursor = res.nextCursor;
    } else if (account.provider === "MS365_OAUTH") {
      const token = await getValidOAuthAccessToken(account);
      const res = await fetchMsGraphMessages(token, 25);
      fetchedMessages = res.messages;
      nextCursor = res.nextCursor;
    } else if (account.provider === "IMAP_SMTP") {
      const username =
        decryptEmailSecret({
          value: account.usernameEncrypted,
          iv: account.usernameIv,
          tag: account.usernameTag,
        }) || account.email;
      const password = decryptEmailSecret({
        value: account.passwordEncrypted,
        iv: account.passwordIv,
        tag: account.passwordTag,
      });
      if (!account.imapHost || !password) {
        throw new Error("IMAP host or password is missing for this mailbox");
      }
      const res = await fetchRecentImapMessages(
        {
          host: account.imapHost,
          port: account.imapPort || 993,
          secure: account.imapSecure ?? true,
          username,
          password,
        },
        25,
        account.syncCursor
      );
      fetchedMessages = res.messages;
      nextCursor = res.nextCursor;
    }

    let ingested = 0;
    let skippedDuplicates = 0;

    for (const msg of fetchedMessages) {
      const res = await ingestNormalizedEmailMessage({
        companyId,
        accountId: account.id,
        message: msg,
      });
      if (res.ingested) ingested++;
      else if (res.deduplicated) skippedDuplicates++;
    }

    await prisma.emailAccount.update({
      where: { id: account.id },
      data: {
        syncStatus: "HEALTHY",
        syncCursor: nextCursor,
        lastSyncedAt: new Date(),
        lastError: null,
      },
    });

    return {
      success: true,
      accountId: account.id,
      fetched: fetchedMessages.length,
      ingested,
      skippedDuplicates,
      nextCursor,
    };
  } catch (err: any) {
    const errorMsg = err?.message || "Mailbox synchronization failed";
    await prisma.emailAccount.update({
      where: { id: account.id },
      data: {
        syncStatus: "ERROR",
        lastError: errorMsg,
      },
    });
    return {
      success: false,
      accountId: account.id,
      fetched: 0,
      ingested: 0,
      skippedDuplicates: 0,
      error: errorMsg,
    };
  }
}

/**
 * Sends a message, saves a draft, or schedules an email from the Unified Inbox.
 * Supports Reply / Reply-All / Forward RFC-5322 threading, CC/BCC, signatures, and attachments.
 */
export async function sendFromUnifiedInbox(params: {
  companyId: string;
  userId: string;
  accountId?: string | null;
  identityId?: string | null;
  threadId?: string | null;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  htmlBody: string;
  textBody?: string;
  signatureId?: string | null;
  inReplyTo?: string | null;
  references?: string[];
  attachments?: Array<{
    filename: string;
    mimeType: string;
    contentBase64: string;
  }>;
  mode: "SEND" | "DRAFT" | "SCHEDULE";
  scheduledFor?: string | null;
  idempotencyKey?: string;
}) {
  const {
    companyId,
    userId,
    accountId,
    identityId,
    threadId,
    to,
    cc = [],
    bcc = [],
    subject,
    htmlBody,
    textBody,
    signatureId,
    inReplyTo,
    references = [],
    attachments = [],
    mode,
    scheduledFor,
    idempotencyKey,
  } = params;

  let finalHtml = sanitizeEmailHtml(htmlBody);
  if (signatureId) {
    const sig = await prisma.emailSignature.findFirst({
      where: { id: signatureId, companyId },
      select: { htmlContent: true },
    });
    if (sig?.htmlContent) {
      finalHtml = `${finalHtml}<br/><div style="margin-top:16px;padding-top:12px;border-top:1px solid #e2e8f0;">${sig.htmlContent}</div>`;
    }
  }

  const snippet = buildSnippet(textBody, finalHtml);
  const rfcMessageId = `<sp_${crypto.randomUUID()}@salesmanpro.store>`;

  // Resolve sender info from selected EmailAccount or EmailIdentity or Company
  const [account, identity, company] = await Promise.all([
    accountId ? prisma.emailAccount.findFirst({ where: { id: accountId, companyId } }) : null,
    identityId ? prisma.emailIdentity.findFirst({ where: { id: identityId, companyId } }) : null,
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true, contactEmail: true } }),
  ]);

  const fromEmail = account?.email || identity?.email || company?.contactEmail || "no-reply@salesmanpro.store";
  const fromName = account?.displayName || identity?.displayName || company?.name || "SalesmanPro";

  // Ensure thread exists
  let resolvedThreadId = threadId || null;
  if (resolvedThreadId) {
    const owned = await prisma.emailThread.findFirst({
      where: { id: resolvedThreadId, companyId },
      select: { id: true },
    });
    if (!owned) resolvedThreadId = null;
  }

  if (!resolvedThreadId) {
    const newThread = await prisma.emailThread.create({
      data: {
        companyId,
        accountId: account?.id || null,
        identityId: identity?.id || null,
        subject: subject || "(No Subject)",
        normalizedSubject: normalizeEmailSubject(subject),
        snippet,
        participants: Array.from(new Set([fromEmail.toLowerCase(), ...to.map((e) => e.toLowerCase())])),
        folder: mode === "DRAFT" ? "DRAFTS" : "SENT",
        isUnread: false,
        unreadCount: 0,
        messageCount: 1,
        hasAttachments: attachments.length > 0,
        lastMessageAt: new Date(),
      },
    });
    resolvedThreadId = newThread.id;
  } else {
    await prisma.emailThread.update({
      where: { id: resolvedThreadId },
      data: {
        snippet,
        lastMessageAt: new Date(),
        messageCount: { increment: 1 },
        ...(attachments.length > 0 ? { hasAttachments: true } : {}),
      },
    });
  }

  const parsedAttachments: EmailAttachmentInput[] = attachments.map((a) => ({
    filename: a.filename,
    content: Buffer.from(a.contentBase64, "base64"),
    contentType: a.mimeType || "application/octet-stream",
  }));

  // Draft or Scheduled Mode (persisted without immediate dispatch)
  if (mode === "DRAFT" || mode === "SCHEDULE") {
    const msg = await prisma.emailMessage.create({
      data: {
        companyId,
        threadId: resolvedThreadId,
        accountId: account?.id || null,
        direction: "OUTBOUND",
        rfcMessageId,
        inReplyTo: inReplyTo || null,
        references,
        fromEmail: fromEmail.toLowerCase(),
        fromName,
        to: to.map((e) => e.toLowerCase()),
        cc: cc.map((e) => e.toLowerCase()),
        bcc: bcc.map((e) => e.toLowerCase()),
        subject: subject || "(No Subject)",
        htmlBody: finalHtml,
        textBody: textBody || snippet,
        snippet,
        isRead: true,
        isDraft: mode === "DRAFT",
        isScheduled: mode === "SCHEDULE",
        scheduledFor: mode === "SCHEDULE" && scheduledFor ? new Date(scheduledFor) : null,
        deliveryStatus: mode === "DRAFT" ? "DRAFT" : "SCHEDULED",
        createdByUserId: userId,
      },
    });
    return { success: true, threadId: resolvedThreadId, messageId: msg.id, status: msg.deliveryStatus };
  }

  // Live SEND path
  const headers: Record<string, string> = { "Message-ID": rfcMessageId };
  if (inReplyTo) headers["In-Reply-To"] = inReplyTo;
  if (references.length > 0) headers["References"] = references.join(" ");

  const emailPayload: EmailPayload = {
    to,
    cc: cc.length > 0 ? cc : undefined,
    bcc: bcc.length > 0 ? bcc : undefined,
    subject: subject || "(No Subject)",
    html: finalHtml,
    text: textBody || snippet,
    sender: { fromName, fromEmail, replyTo: fromEmail },
    headers,
    attachments: parsedAttachments.length > 0 ? parsedAttachments : undefined,
  };

  let dispatchResult: { success: boolean; messageId?: string; error?: string };

  if (
    account?.provider === "GMAIL_OAUTH" ||
    account?.provider === "MS365_OAUTH" ||
    (account?.provider === "IMAP_SMTP" && account.smtpHost)
  ) {
    // Enforce centralized email usage metering on direct connected-mailbox sends
    const { EmailUsageEngine } = await import("@/lib/email/usage/emailUsageEngine");
    const reservation = await EmailUsageEngine.reserveEmailCredit({
      companyId,
      recipient: to[0],
      template: "DIRECT_MESSAGE",
      category: "TRANSACTIONAL",
      billingCategory: "BUSINESS_COMM",
      idempotencyKey: idempotencyKey || `mailbox_${companyId}_${rfcMessageId}`,
      provider: account.provider,
    });

    if (!reservation.allowed) {
      dispatchResult = {
        success: false,
        error:
          reservation.error ||
          "Email credits exhausted. Purchase a top-up package to continue sending.",
      };
    } else {
      try {
        if (account.provider === "GMAIL_OAUTH") {
          const token = await getValidOAuthAccessToken(account);
          dispatchResult = await sendViaGmailOAuth(token, emailPayload);
        } else if (account.provider === "MS365_OAUTH") {
          const token = await getValidOAuthAccessToken(account);
          dispatchResult = await sendViaMsGraphOAuth(token, emailPayload);
        } else {
          const username =
            decryptEmailSecret({
              value: account.usernameEncrypted,
              iv: account.usernameIv,
              tag: account.usernameTag,
            }) || account.email;
          const password = decryptEmailSecret({
            value: account.passwordEncrypted,
            iv: account.passwordIv,
            tag: account.passwordTag,
          });
          const smtp = new SmtpProvider({
            host: account.smtpHost!,
            port: account.smtpPort || 587,
            secure: account.smtpSecure ?? false,
            username,
            password: password || undefined,
          });
          dispatchResult = await smtp.send(emailPayload);
        }
      } catch (err: any) {
        dispatchResult = {
          success: false,
          error: err?.message || "Connected mailbox send failed",
        };
      }

      if (reservation.reservationId) {
        await EmailUsageEngine.reconcileEmailSend(reservation.reservationId, {
          success: dispatchResult.success,
          provider: account.provider,
          providerMessageId: dispatchResult.messageId || null,
          error: dispatchResult.error || null,
        }).catch(() => {});
      }
    }
  } else {
    dispatchResult = await EmailService.sendEmail({
      tenantType: "STORE",
      companyId,
      identityId: identity?.id,
      category: "TRANSACTIONAL",
      billingCategory: "BUSINESS_COMM",
      template: "DIRECT_MESSAGE",
      recipient: to[0],
      cc: cc.length > 0 ? cc : undefined,
      bcc: bcc.length > 0 ? bcc : undefined,
      replyTo: fromEmail,
      headers,
      attachments: parsedAttachments.length > 0 ? parsedAttachments : undefined,
      data: {
        subject: subject || "(No Subject)",
        headline: subject || "Message",
        bodyText: textBody || snippet,
        htmlContent: finalHtml,
      },
      async: false,
      idempotencyKey,
    });
  }

  const savedMsg = await prisma.emailMessage.create({
    data: {
      companyId,
      threadId: resolvedThreadId,
      accountId: account?.id || null,
      direction: "OUTBOUND",
      rfcMessageId,
      inReplyTo: inReplyTo || null,
      references,
      providerMessageId: dispatchResult.messageId || null,
      fromEmail: fromEmail.toLowerCase(),
      fromName,
      to: to.map((e) => e.toLowerCase()),
      cc: cc.map((e) => e.toLowerCase()),
      bcc: bcc.map((e) => e.toLowerCase()),
      subject: subject || "(No Subject)",
      htmlBody: finalHtml,
      textBody: textBody || snippet,
      snippet,
      isRead: true,
      isDraft: false,
      isScheduled: false,
      sentAt: dispatchResult.success ? new Date() : null,
      deliveryStatus: dispatchResult.success ? "SENT" : "FAILED",
      createdByUserId: userId,
    },
  });

  if (parsedAttachments.length > 0) {
    await prisma.emailAttachment.createMany({
      data: parsedAttachments.map((att) => ({
        companyId,
        messageId: savedMsg.id,
        filename: att.filename,
        mimeType: att.contentType || "application/octet-stream",
        sizeBytes: Buffer.isBuffer(att.content) ? att.content.length : Buffer.byteLength(att.content),
        storageKey: `inline_${savedMsg.id}_${att.filename}`,
        scanStatus: "CLEAN",
      })),
    });
  }

  return {
    success: dispatchResult.success,
    threadId: resolvedThreadId,
    messageId: savedMsg.id,
    providerMessageId: dispatchResult.messageId,
    error: dispatchResult.error,
  };
}
