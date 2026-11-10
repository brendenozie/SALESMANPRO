/**
 * lib/outreach/campaignService.ts
 *
 * Multi-Channel Campaign Lifecycle & Execution Service for SalesmanPro.
 * Manages Draft -> Review -> Approved -> Processing -> Completed lifecycle,
 * audience iteration, delivery tracking, pause/resume, and cancellation.
 */

import prisma from "@/server/db/prismadb";
import { CommunicationService } from "./communicationService";
import { AudienceResolver } from "./audienceResolver";
import { OutreachChannel, OutreachCampaignStatus } from "./types";
import { enqueueCampaignJob } from "./queue/outreachQueue";

export interface CreateCampaignInput {
  companyId: string;
  name: string;
  objective?: string;
  channel: OutreachChannel;
  contentSubject?: string;
  contentBody: string;
  headline?: string;
  badgeText?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  audienceFilter?: Record<string, any>;
  scheduledAt?: Date | null;
  approvedBy?: string;
}

export class CampaignService {
  /**
   * Creates a new campaign in DRAFT or REVIEW status.
   */
  static async createCampaign(input: CreateCampaignInput) {
    const {
      companyId,
      name,
      objective = "LEAD_OUTREACH",
      channel,
      contentSubject,
      contentBody,
      headline,
      badgeText,
      ctaLabel,
      ctaUrl,
      audienceFilter = {},
      scheduledAt,
      approvedBy,
    } = input;

    // Calculate audience size
    const audience = await AudienceResolver.resolveAudience(companyId, audienceFilter);

    const campaign = await prisma.outreachCampaign.create({
      data: {
        companyId,
        name: name.trim(),
        objective,
        channel,
        status: approvedBy ? "APPROVED" : "DRAFT",
        contentSubject: contentSubject?.trim() || null,
        contentBody: contentBody.trim(),
        headline: headline?.trim() || null,
        badgeText: badgeText?.trim() || null,
        ctaLabel: ctaLabel?.trim() || null,
        ctaUrl: ctaUrl?.trim() || null,
        audienceFilter,
        scheduledAt: scheduledAt || null,
        totalRecipients: audience.totalCount,
        approvedBy: approvedBy || null,
        approvedAt: approvedBy ? new Date() : null,
      },
    });

    return campaign;
  }

  /**
   * Approves a campaign for execution.
   */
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

  /**
   * Pauses an active campaign.
   */
  static async pauseCampaign(campaignId: string, companyId: string) {
    return prisma.outreachCampaign.updateMany({
      where: { id: campaignId, companyId, status: "PROCESSING" },
      data: { status: "PAUSED" },
    });
  }

  /**
   * Resumes a paused campaign.
   */
  static async resumeCampaign(campaignId: string, companyId: string) {
    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id: campaignId, companyId, status: "PAUSED" },
    });

    if (!campaign) throw new Error("Campaign not paused or not found");

    // Kick off server-side execution
    this.executeCampaign(campaignId, companyId).catch((err) =>
      console.error("[CampaignService] Async resume failed:", err)
    );

    return { success: true, message: "Campaign resumed" };
  }

  /**
   * Cancels a campaign.
   */
  static async cancelCampaign(campaignId: string, companyId: string) {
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
   * Executes an approved campaign server-side.
   */
  static async executeCampaign(campaignId: string, companyId: string) {
    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id: campaignId, companyId },
    });

    if (!campaign) throw new Error("Campaign not found");
    if (campaign.status === "CANCELLED" || campaign.status === "COMPLETED") {
      return;
    }

    // Attempt to delegate to BullMQ persistent queue if Redis is online
    const enqueued = await enqueueCampaignJob({ campaignId, companyId });
    if (enqueued) {
      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: {
          status: "PROCESSING",
          startedAt: campaign.startedAt || new Date(),
        },
      });
      return { success: true, enqueued: true };
    }

    // Fallback: execute inline server-side loop
    await prisma.outreachCampaign.update({
      where: { id: campaignId },
      data: {
        status: "PROCESSING",
        startedAt: campaign.startedAt || new Date(),
      },
    });

    const audience = await AudienceResolver.resolveAudience(
      companyId,
      (campaign.audienceFilter as any) || {}
    );

    // Find already contacted recipients to prevent duplicates
    const existingLogs = await prisma.outreachMessageLog.findMany({
      where: { campaignId },
      select: { recipient: true },
    });
    const alreadyContacted = new Set(existingLogs.map((l) => l.recipient));

    let sent = campaign.sentCount;
    let failed = campaign.failedCount;

    for (const member of audience.members) {
      // Check if campaign was paused or cancelled mid-execution
      const current = await prisma.outreachCampaign.findUnique({
        where: { id: campaignId },
        select: { status: true },
      });
      if (current?.status === "PAUSED" || current?.status === "CANCELLED") {
        break;
      }

      const targetRecipient =
        campaign.channel === "EMAIL"
          ? member.email
          : member.phone;

      if (!targetRecipient || alreadyContacted.has(targetRecipient)) {
        continue;
      }

      // Personalize message body
      const personalized = campaign.contentBody
        .replace(/{{name}}/g, member.name)
        .replace(/{{businessName}}/g, member.name);

      try {
        const result = await CommunicationService.sendDirectMessage({
          companyId,
          leadId: member.sourceType === "LEAD" ? member.id : undefined,
          recipient: targetRecipient,
          recipientName: member.name,
          channel: campaign.channel as OutreachChannel,
          contentSubject: campaign.contentSubject || undefined,
          contentBody: personalized,
          campaignId: campaign.id,
        });

        if (result.success) {
          sent++;
        } else {
          failed++;
        }
      } catch (err) {
        failed++;
      }

      alreadyContacted.add(targetRecipient);

      // Periodically update counts
      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: {
          sentCount: sent,
          failedCount: failed,
        },
      });

      // Small throttling delay to avoid flood
      await new Promise((r) => setTimeout(r, 200));
    }

    // Finalize status
    const finalCheck = await prisma.outreachCampaign.findUnique({
      where: { id: campaignId },
      select: { status: true },
    });

    if (finalCheck?.status === "PROCESSING") {
      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          sentCount: sent,
          failedCount: failed,
        },
      });
    }
  }
}

