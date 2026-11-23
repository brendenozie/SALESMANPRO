/**
 * lib/outreach/types.ts
 *
 * Core domain types and DTOs for the SALESmanPRO AI-Powered Outreach,
 * Communication & Customer Engagement Centre.
 */

export type OutreachChannel = "EMAIL" | "WHATSAPP" | "SMS" | "OMNICHANNEL";

export type OutreachDeliveryStatus =
  | "DRAFTED"
  | "QUEUED"
  | "SUBMITTED"
  | "ACCEPTED"
  | "SENT"
  | "DELIVERED"
  | "READ"
  | "REPLIED"
  | "FAILED"
  | "CANCELLED";

export type OutreachCampaignStatus =
  | "DRAFT"
  | "REVIEW"
  | "APPROVED"
  | "SCHEDULED"
  | "QUEUED"
  | "PROCESSING"
  | "COMPLETED"
  | "PAUSED"
  | "CANCELLED"
  | "FAILED";

export interface SendDirectMessageOptions {
  companyId: string;
  crmScope?: "PLATFORM" | "STORE";
  leadId?: string;
  recipient: string; // Phone number or email
  recipientName?: string;
  channel: OutreachChannel;
  contentSubject?: string;
  contentBody: string;
  headline?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  campaignId?: string;
  stepId?: string;
  metadata?: Record<string, any>;
  userId?: string;
  category?: "TRANSACTIONAL" | "MARKETING" | "SYSTEM";
}

export interface SendDirectMessageResult {
  success: boolean;
  logId: string;
  status: OutreachDeliveryStatus;
  provider: string;
  providerMessageId?: string;
  error?: string;
  costEstimate?: number;
}

export interface AudienceFilterCriteria {
  stage?: string; // cold, replied, interested, paid, all
  channel?: OutreachChannel;
  source?: string;
  search?: string;
  consentOnly?: boolean;
}

export interface AudienceMember {
  id: string;
  sourceType: "LEAD" | "CONSUMER" | "ORDER";
  name: string;
  phone?: string;
  email?: string;
  preferredChannel: OutreachChannel;
  stage: string;
  consentStatus: string;
  totalOrders?: number;
  totalSpent?: number;
}

export interface OutreachAnalyticsSummary {
  totalMessages: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  repliedCount: number;
  failedCount: number;
  deliveryRate: number;
  replyRate: number;
  totalCostEstimate: number;
  aiCreditsConsumed: number;
  byChannel: {
    email: { sent: number; delivered: number; failed: number };
    whatsapp: { sent: number; delivered: number; read: number; failed: number };
    sms: { sent: number; delivered: number; failed: number };
  };
}

