/**
 * lib/email/types.ts
 *
 * Core type definitions for the SalesmanPro Multi-Tenant Email Architecture.
 * Strictly separates server-side models from client-safe DTOs.
 */

export type EmailTenantType = "PLATFORM" | "GHUBA" | "STORE";

export type EmailProviderType = "SMTP" | "RESEND" | "SENDGRID" | "AWS_SES" | "POSTMARK";

export type EmailCategory = "TRANSACTIONAL" | "MARKETING" | "SYSTEM";

export type EmailTemplateId =
  | "ACCOUNT_VERIFICATION"
  | "PASSWORD_RESET"
  | "WELCOME"
  | "ORDER_CONFIRMED"
  | "ORDER_STATUS_UPDATE"
  | "INQUIRY_REPLY"
  | "DIRECT_MESSAGE"
  | "CONTACT_SUBMISSION"
  | "BACKUP_ALERT"
  | "TEST_EMAIL"
  | "PROMOTIONAL_ANNOUNCEMENT"
  | "CUSTOM_NEWSLETTER"
  | "SYSTEM_COMMUNICATION";

export interface EmailSenderIdentity {
  fromName: string;
  fromEmail: string;
  replyTo?: string;
}

export interface DecryptedEmailCredentials {
  host?: string;
  port?: number;
  secure?: boolean;
  region?: string;
  username?: string;
  password?: string;
  apiKey?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  serverToken?: string;
}

export interface EmailBrandingContext {
  brandName: string;
  logoUrl?: string | null;
  primaryColor?: string;
  websiteUrl?: string;
  supportEmail?: string;
  supportPhone?: string | null;
  address?: string | null;
  currency?: string;
  socialLinks?: Record<string, string>;
}

export interface EmailAttachmentInput {
  filename: string;
  content: string | Buffer;
  contentType?: string;
  cid?: string;
}

export interface EmailPayload {
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject: string;
  html: string;
  text?: string;
  sender: EmailSenderIdentity;
  replyTo?: string;
  headers?: Record<string, string>;
  attachments?: EmailAttachmentInput[];
}

export interface EmailSendResult {
  success: boolean;
  messageId?: string;
  provider: EmailProviderType;
  error?: string;
  accepted?: string[];
  rejected?: string[];
  deduplicated?: boolean;
  billingCode?: "ACCOUNT_SUSPENDED" | "INSUFFICIENT_EMAIL_CREDITS";
  billingTreatment?: string;
  heldJobId?: string;
}

export interface SendEmailOptions {
  tenantType: EmailTenantType;
  companyId?: string; // Authoritative store / company ID if tenantType === "STORE"
  locationId?: string; // Optional branch/location attribution
  identityId?: string; // Optional specific EmailIdentity ID for multi-identity sending
  category?: EmailCategory; // Defaults to TRANSACTIONAL; MARKETING enforces marketingEnabled & suppression
  billingCategory?: import("./usage/types").EmailBillingCategory; // Fine-grained metering/protection category
  template: EmailTemplateId;
  recipient: string;
  cc?: string | string[];
  bcc?: string | string[];
  data: Record<string, any>;
  replyTo?: string;
  headers?: Record<string, string>;
  attachments?: EmailAttachmentInput[];
  async?: boolean; // Default true: uses BullMQ queue. Set false for direct sync sending (e.g. test email)
  idempotencyKey?: string;
}

export interface EmailConfigDTO {
  id?: string;
  scope: EmailTenantType;
  companyId?: string | null;
  provider: EmailProviderType;
  fromName: string;
  fromEmail: string;
  replyTo?: string;
  host?: string;
  port?: number;
  secure?: boolean;
  region?: string;
  username?: string; // Displayed masked or empty
  hasPassword?: boolean;
  hasApiKey?: boolean;
  enabled: boolean;
  verified: boolean;
  verificationStatus: "UNVERIFIED" | "VERIFIED" | "FAILED";
  lastVerifiedAt?: string | null;
  lastError?: string | null;
}

export interface EmailDeliveryLogDTO {
  id: string;
  scope: string;
  companyId?: string | null;
  recipient: string;
  template: string;
  provider: string;
  fromAddress: string;
  status: "QUEUED" | "PROCESSING" | "SENT" | "FAILED";
  providerMessageId?: string | null;
  error?: string | null;
  attempts: number;
  createdAt: string;
  sentAt?: string | null;
}
