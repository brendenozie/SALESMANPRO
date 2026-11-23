/**
 * lib/email/mailbox/types.ts
 *
 * Provider-independent contracts for connecting, synchronizing, and sending
 * through existing business mailboxes (Gmail OAuth, Microsoft 365 OAuth, Generic IMAP/SMTP, Inbound Webhooks).
 */

export type MailboxProviderType =
  | "GMAIL_OAUTH"
  | "MS365_OAUTH"
  | "IMAP_SMTP"
  | "INBOUND_WEBHOOK";

export interface NormalizedIncomingEmail {
  providerMessageId?: string;
  rfcMessageId?: string;
  inReplyTo?: string;
  references?: string[];
  direction: "INBOUND" | "OUTBOUND";
  fromEmail: string;
  fromName?: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  subject: string;
  htmlBody?: string;
  textBody?: string;
  snippet?: string;
  receivedAt?: Date;
  sentAt?: Date;
  isRead?: boolean;
  folder?: "INBOX" | "SENT" | "ARCHIVE" | "SPAM" | "TRASH";
  attachments?: Array<{
    filename: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    storageUrl?: string;
    inlineCid?: string;
  }>;
}

export interface MailboxSyncResult {
  success: boolean;
  accountId: string;
  fetched: number;
  ingested: number;
  skippedDuplicates: number;
  nextCursor?: string | null;
  error?: string;
}
