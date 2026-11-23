/**
 * lib/outreach/campaignService.ts
 *
 * Multi-Channel Campaign & Sequence Lifecycle Service for SalesmanPro CRM.
 * Manages Draft -> Review -> Approved -> Processing -> Completed lifecycle,
 * pre-send safety checks, controlled batch sending, multi-step sequences,
 * test sends, pause/resume, and cancellation.
 */

import prisma from "@/server/db/prismadb";
import { CommunicationService } from "./communicationService";
import { OutreachChannel } from "./types";
import { enqueueCampaignJob } from "./queue/outreachQueue";
import { CampaignSafetyService } from "@/lib/crm/campaignSafetyService";
import {
  DEFAULT_LANDING_PAGE_URL,
  personalizeAcquisitionMessage,
  SALESMANPRO_ACQUISITION_SEQUENCE,
} from "@/lib/crm/acquisitionTemplates";
import { CrmScope } from "@/lib/crm/constants";

export interface CreateCampaignInput {
  companyId: string;
  crmScope?: CrmScope;
  campaignType?: "BROADCAST" | "SEQUENCE";
  name: string;
  objective?: string;
  channel: OutreachChannel;
  contentSubject?: string;
  previewText?: string;
  contentBody: string;
  headline?: string;
  badgeText?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  landingPageUrl?: string;
  utmCampaign?: string;
  audienceFilter?: Record<string, any>;
  scheduledAt?: Date | null;
  endsAt?: Date | null;
  sendingWindowStart?: number;
  sendingWindowEnd?: number;
  timezone?: string;
  dailySendLimit?: number;
  batchSize?: number;
  ownerUserId?: string;
  approvedBy?: string;
  sequenceSteps?: Array<{
    stepOrder: number;
    name: string;
    delayDays: number;
    subject: string;
    subjectAlt?: string[];
    previewText?: string;
    headline?: string;
    body: string;
    ctaLabel?: string;
    ctaUrl?: string;
    segmentFilter?: string;
  }>;
}

export class CampaignService {
  /**
   * Creates a new campaign (BROADCAST or SEQUENCE) in DRAFT status.
   */
  static async createCampaign(input: CreateCampaignInput) {
    const {
      companyId,
      crmScope = "STORE",
      campaignType = "BROADCAST",
      name,
      objective = "LEAD_OUTREACH",
      channel,
      contentSubject,
      previewText,
      contentBody,
      headline,
      badgeText,
      ctaLabel,
      ctaUrl,
      landingPageUrl,
      utmCampaign,
      audienceFilter = {},
      scheduledAt,
      endsAt,
      sendingWindowStart = 8,
      sendingWindowEnd = 18,
      timezone = "Africa/Nairobi",
      dailySendLimit = 50,
      batchSize = 25,
      ownerUserId,
      approvedBy,
      sequenceSteps,
    } = input;

    const leadWhere: Record<string, any> =
      crmScope === "PLATFORM"
        ? { companyId, crmScope: "PLATFORM", doNotContact: { not: true }, consentStatus: { not: "UNSUBSCRIBED" } }
        : { companyId, crmScope: { not: "PLATFORM" }, doNotContact: { not: true }, consentStatus: { not: "UNSUBSCRIBED" } };

    const estimatedTotal = await prisma.lead.count({ where: leadWhere });

    const campaign = await prisma.outreachCampaign.create({
      data: {
        companyId,
        crmScope,
        campaignType,
        name: name.trim(),
        objective,
        channel,
        status: approvedBy ? "APPROVED" : "DRAFT",
        contentSubject: contentSubject?.trim() || null,
        previewText: previewText?.trim() || null,
        contentBody: contentBody.trim(),
        headline: headline?.trim() || null,
        badgeText: badgeText?.trim() || null,
        ctaLabel: ctaLabel?.trim() || null,
        ctaUrl: ctaUrl?.trim() || null,
        landingPageUrl: landingPageUrl?.trim() || DEFAULT_LANDING_PAGE_URL,
        utmCampaign: utmCampaign?.trim() || null,
        audienceFilter,
        scheduledAt: scheduledAt || null,
        endsAt: endsAt || null,
        sendingWindowStart,
        sendingWindowEnd,
        timezone,
        dailySendLimit: Math.max(1, Math.min(1000, dailySendLimit)),
        batchSize: Math.max(1, Math.min(200, batchSize)),
        ownerUserId: ownerUserId || null,
        totalRecipients: estimatedTotal,
        approvedBy: approvedBy || null,
        approvedAt: approvedBy ? new Date() : null,
        ...(sequenceSteps && sequenceSteps.length > 0
          ? {
            sequenceSteps: {
              create: sequenceSteps.map((s) => ({
                stepOrder: s.stepOrder,
                name: s.name,
                delayDays: s.delayDays,
                subject: s.subject,
                subjectAlt: s.subjectAlt || [],
                previewText: s.previewText || null,
                headline: s.headline || null,
                body: s.body,
                ctaLabel: s.ctaLabel || null,
                ctaUrl: s.ctaUrl || null,
                segmentFilter: s.segmentFilter || null,
              })),
            },
          }
          : {}),
      },
      include: { sequenceSteps: { orderBy: { stepOrder: "asc" } } },
    });

    return campaign;
  }

  /**
   * Seeds the verified 6-step SalesmanPro Email Acquisition Sequence in DRAFT mode
   * for Super Admin review, test sending, and controlled rollout.
   */
  static async seedPlatformAcquisitionCampaign(companyId: string, ownerUserId: string) {
    const first = SALESMANPRO_ACQUISITION_SEQUENCE[0];
    return this.createCampaign({
      companyId,
      crmScope: "PLATFORM",
      campaignType: "SEQUENCE",
      name: "SalesmanPro Platform Acquisition — 6-Step Email Sequence",
      objective: "ACQUISITION_SEQUENCE",
      channel: "EMAIL",
      contentSubject: first.subject,
      previewText: first.previewText,
      contentBody: first.body,
      headline: first.headline,
      ctaLabel: first.ctaLabel,
      ctaUrl: `${DEFAULT_LANDING_PAGE_URL}?utm_source=email&utm_medium=crm&utm_campaign=salesmanpro_acq_v1`,
      landingPageUrl: DEFAULT_LANDING_PAGE_URL,
      utmCampaign: "salesmanpro_acq_v1",
      audienceFilter: { stage: "all" },
      dailySendLimit: 25,
      batchSize: 25,
      sendingWindowStart: 8,
      sendingWindowEnd: 17,
      timezone: "Africa/Nairobi",
      ownerUserId,
      sequenceSteps: SALESMANPRO_ACQUISITION_SEQUENCE.map((s) => ({
        ...s,
        ctaUrl: `${DEFAULT_LANDING_PAGE_URL}?utm_source=email&utm_medium=crm&utm_campaign=salesmanpro_acq_v1&utm_content=step_${s.stepOrder}`,
      })),
    });
  }

  /**
   * Sends a single safe test email to the administrator's inbox before approving a campaign.
   */
  static async sendTestEmail(params: {
    campaignId: string;
    companyId: string;
    testEmail: string;
    stepOrder?: number;
    userId?: string;
  }) {
    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id: params.campaignId, companyId: params.companyId },
      include: { sequenceSteps: { orderBy: { stepOrder: "asc" } } },
    });
    if (!campaign) throw new Error("Campaign not found");

    const step =
      params.stepOrder && campaign.sequenceSteps.length > 0
        ? campaign.sequenceSteps.find((s) => s.stepOrder === params.stepOrder) || campaign.sequenceSteps[0]
        : campaign.sequenceSteps[0];

    const rawSubject = step?.subject || campaign.contentSubject || campaign.name;
    const rawBody = step?.body || campaign.contentBody;
    const rawHeadline = step?.headline || campaign.headline || rawSubject;
    const rawCtaUrl = step?.ctaUrl || campaign.ctaUrl || DEFAULT_LANDING_PAGE_URL;

    const personalized = personalizeAcquisitionMessage(
      { subject: rawSubject, body: rawBody, headline: rawHeadline, ctaUrl: rawCtaUrl },
      {
        name: "Test Recipient",
        businessName: "Sample Retail Store",
        businessType: "Retail",
        city: "Nairobi",
        email: params.testEmail,
        landingUrl: rawCtaUrl,
      }
    );

    return CommunicationService.sendDirectMessage({
      companyId: params.companyId,
      crmScope: (campaign.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope,
      recipient: params.testEmail.trim().toLowerCase(),
      recipientName: "Test Recipient",
      channel: "EMAIL",
      contentSubject: `[TEST] ${personalized.subject}`,
      contentBody: personalized.body,
      headline: personalized.headline,
      ctaLabel: step?.ctaLabel || campaign.ctaLabel || "Explore SalesmanPro",
      ctaUrl: personalized.ctaUrl,
      userId: params.userId,
      category: "TRANSACTIONAL",
      metadata: { isTestSend: true, campaignId: campaign.id, stepOrder: step?.stepOrder || 1 },
    });
  }

  static async approveCampaign(campaignId: string, companyId: string, approvedBy: string) {
    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id: campaignId, companyId },
    });

    if (!campaign) throw new Error("Campaign not found");
    if (campaign.status === "COMPLETED" || campaign.status === "PROCESSING") {
      throw new Error(`Cannot approve campaign in status ${campaign.status}`);
    }

    return prisma.outreachCampaign.update({
      where: { id: campaignId },
      data: {
        status: "APPROVED",
        approvedBy,
        approvedAt: new Date(),
      },
    });
  }

  static async pauseCampaign(campaignId: string, companyId: string) {
    return prisma.outreachCampaign.updateMany({
      where: { id: campaignId, companyId, status: { in: ["PROCESSING", "SCHEDULED", "QUEUED"] } },
      data: { status: "PAUSED" },
    });
  }

  static async resumeCampaign(campaignId: string, companyId: string) {
    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id: campaignId, companyId, status: "PAUSED" },
    });

    if (!campaign) throw new Error("Campaign not paused or not found");

    this.executeCampaign(campaignId, companyId).catch((err) =>
      console.error("[CampaignService] Async resume failed:", err)
    );

    return { success: true, message: "Campaign resumed" };
  }

  static async cancelCampaign(campaignId: string, companyId: string) {
    await prisma.campaignEnrollment.updateMany({
      where: { campaignId, status: "ACTIVE" },
      data: { status: "CANCELLED", exitedReason: "Campaign cancelled" },
    });

    return prisma.outreachCampaign.updateMany({
      where: {
        id: campaignId,
        companyId,
        status: { in: ["DRAFT", "REVIEW", "APPROVED", "SCHEDULED", "PAUSED", "PROCESSING"] },
      },
      data: {
        status: "CANCELLED",
        completedAt: new Date(),
      },
    });
  }

  /**
   * Executes an approved campaign with strict safety preflight, daily send cap,
   * and controlled batch rollout. Never blasts 1,000+ recipients at once.
   */
  static async executeCampaign(
    campaignId: string,
    companyId: string,
    options?: { batchLimit?: number; allowSmallGmailTestBatch?: boolean }
  ) {
    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id: campaignId, companyId },
      include: { sequenceSteps: { where: { isActive: true }, orderBy: { stepOrder: "asc" } } },
    });

    if (!campaign) throw new Error("Campaign not found");
    if (campaign.status === "CANCELLED" || campaign.status === "COMPLETED") {
      return { success: false, message: `Campaign is already ${campaign.status}` };
    }
    if (campaign.status === "DRAFT" || campaign.status === "REVIEW") {
      throw new Error("Campaign must be APPROVED before execution.");
    }

    // 1. Run mandatory pre-send safety preflight
    const preflight = await CampaignSafetyService.runPreflightCheck(campaignId, companyId);
    const maxBatch = Math.min(
      options?.batchLimit || campaign.batchSize || 25,
      campaign.dailySendLimit || 50
    );

    if (
      campaign.channel === "EMAIL" &&
      preflight.sender.isFallbackSharedGmail &&
      (!options?.allowSmallGmailTestBatch || maxBatch > 25)
    ) {
      throw new Error(
        `Safety Gate Blocked: Active sender is shared Gmail (${preflight.sender.fromEmail}). Configure an official verified domain provider (AWS SES / Resend / SMTP on @salesmanpro.store) or run an explicit <=25 test batch.`
      );
    }

    if (preflight.eligibleLeadIds.length === 0) {
      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
      return { success: true, sent: 0, message: "No eligible remaining recipients." };
    }

    // Attempt to delegate to BullMQ persistent queue if Redis is online
    const enqueued = await enqueueCampaignJob({ campaignId, companyId });
    if (enqueued) {
      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: {
          status: "PROCESSING",
          startedAt: campaign.startedAt || new Date(),
          totalRecipients: preflight.audience.eligibleCount,
        },
      });
      return { success: true, enqueued: true, eligibleCount: preflight.audience.eligibleCount };
    }

    // Controlled inline batch execution fallback
    await prisma.outreachCampaign.update({
      where: { id: campaignId },
      data: {
        status: "PROCESSING",
        startedAt: campaign.startedAt || new Date(),
        totalRecipients: preflight.audience.eligibleCount,
      },
    });

    const batchIds = preflight.eligibleLeadIds.slice(0, maxBatch);
    const leads = await prisma.lead.findMany({
      where: { id: { in: batchIds } },
    });

    const firstStep = campaign.sequenceSteps[0];
    const crmScope = (campaign.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;

    let sent = campaign.sentCount;
    let failed = campaign.failedCount;

    for (const lead of leads) {
      const current = await prisma.outreachCampaign.findUnique({
        where: { id: campaignId },
        select: { status: true },
      });
      if (current?.status === "PAUSED" || current?.status === "CANCELLED") {
        break;
      }

      const recipient = campaign.channel === "EMAIL" ? lead.email : lead.phone;
      if (!recipient) continue;

      const rawSubject = firstStep?.subject || campaign.contentSubject || campaign.name;
      const rawBody = firstStep?.body || campaign.contentBody;
      const rawHeadline = firstStep?.headline || campaign.headline || rawSubject;
      const rawCtaUrl = firstStep?.ctaUrl || campaign.ctaUrl || campaign.landingPageUrl || DEFAULT_LANDING_PAGE_URL;

      const personalized = personalizeAcquisitionMessage(
        { subject: rawSubject, body: rawBody, headline: rawHeadline, ctaUrl: rawCtaUrl },
        {
          name: lead.name,
          contactName: lead.contactName,
          businessName: lead.businessName,
          businessType: lead.businessType,
          city: lead.city || lead.location,
          email: lead.email,
          landingUrl: rawCtaUrl,
        }
      );

      try {
        const result = await CommunicationService.sendDirectMessage({
          companyId,
          crmScope,
          leadId: lead.id,
          recipient,
          recipientName: lead.contactName || lead.name || lead.businessName || "Prospect",
          channel: campaign.channel as OutreachChannel,
          contentSubject: personalized.subject,
          contentBody: personalized.body,
          headline: personalized.headline,
          ctaLabel: firstStep?.ctaLabel || campaign.ctaLabel || "Explore SalesmanPro",
          ctaUrl: personalized.ctaUrl,
          campaignId: campaign.id,
          stepId: firstStep?.id,
        });

        if (result.success) {
          sent++;
          const nextStep = campaign.sequenceSteps[1];
          const nextSendAt = nextStep
            ? new Date(Date.now() + (nextStep.delayDays || 3) * 24 * 60 * 60 * 1000)
            : null;

          await prisma.campaignEnrollment.upsert({
            where: { campaignId_leadId: { campaignId: campaign.id, leadId: lead.id } },
            create: {
              campaignId: campaign.id,
              leadId: lead.id,
              companyId,
              status: nextStep ? "ACTIVE" : "COMPLETED",
              currentStepOrder: firstStep?.stepOrder || 1,
              lastSentAt: new Date(),
              nextSendAt,
            },
            update: {
              status: nextStep ? "ACTIVE" : "COMPLETED",
              currentStepOrder: firstStep?.stepOrder || 1,
              lastSentAt: new Date(),
              nextSendAt,
            },
          });

          if (firstStep) {
            await prisma.campaignSequenceStep
              .update({
                where: { id: firstStep.id },
                data: { sentCount: { increment: 1 } },
              })
              .catch(() => { });
          }
        } else {
          failed++;
        }
      } catch {
        failed++;
      }

      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: { sentCount: sent, failedCount: failed },
      });

      // Throttling delay to protect sender reputation
      await new Promise((r) => setTimeout(r, 350));
    }

    const remaining = preflight.eligibleLeadIds.length - batchIds.length;
    const finalCheck = await prisma.outreachCampaign.findUnique({
      where: { id: campaignId },
      select: { status: true },
    });

    if (finalCheck?.status === "PROCESSING") {
      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: {
          status: remaining > 0 ? "PAUSED" : "COMPLETED",
          completedAt: remaining > 0 ? null : new Date(),
          sentCount: sent,
          failedCount: failed,
        },
      });
    }

    return { success: true, sent, failed, remaining };
  }
}
