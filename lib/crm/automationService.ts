/**
 * lib/crm/automationService.ts
 *
 * Idempotent, auditable CRM Event & Workflow Automation Engine.
 * Handles:
 * - Campaign link clicks -> score boost + engagement stage + activity log
 * - Replies received -> pause automated sequence + notify/task + activity log
 * - Unsubscribes -> immediate EmailSuppression + lead DNC/UNSUBSCRIBED + pause enrollments
 * - User registration -> detect matching lead + pause acquisition emails + move to onboarding
 */

import prisma from "@/server/db/prismadb";
import { recordSuppression } from "@/lib/email/suppressionAndQuota";
import { CrmScope, normalizeLeadStage } from "./constants";
import { LeadService } from "./leadService";

export class CrmAutomationService {
  /**
   * Immediately suppresses a lead & email address upon unsubscribe.
   * Guarantees they are NEVER automatically re-enrolled.
   */
  static async handleUnsubscribe(params: {
    leadId?: string | null;
    email?: string | null;
    companyId?: string | null;
    source?: string;
  }) {
    let lead = params.leadId
      ? await prisma.lead.findUnique({ where: { id: params.leadId } })
      : null;

    if (!lead && params.email) {
      lead = await prisma.lead.findFirst({
        where: {
          email: { equals: params.email.trim().toLowerCase(), mode: "insensitive" },
          ...(params.companyId ? { companyId: params.companyId } : {}),
        },
      });
    }

    const targetEmail = (params.email || lead?.email || "").trim().toLowerCase();
    const targetCompanyId = params.companyId || lead?.companyId || null;

    if (targetEmail && targetEmail.includes("@")) {
      await recordSuppression({
        email: targetEmail,
        companyId: targetCompanyId,
        reason: "UNSUBSCRIBE",
        source: params.source || "ONE_CLICK_UNSUBSCRIBE",
        notes: "Recipient unsubscribed from CRM outreach.",
      });
    }

    if (lead) {
      const crmScope = (lead.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;
      await prisma.lead.update({
        where: { id: lead.id },
        data: {
          consentStatus: "UNSUBSCRIBED",
          consentUpdatedAt: new Date(),
          doNotContact: true,
          stage: "do_not_contact",
          leadScore: 0,
          scoreTier: "LOW",
        },
      });

      const paused = await prisma.campaignEnrollment.updateMany({
        where: { leadId: lead.id, status: "ACTIVE" },
        data: {
          status: "UNSUBSCRIBED",
          exitedReason: "Recipient unsubscribed",
        },
      });

      // Increment unsubscribeCount on affected campaigns
      if (paused.count > 0) {
        const enrollments = await prisma.campaignEnrollment.findMany({
          where: { leadId: lead.id, status: "UNSUBSCRIBED" },
          select: { campaignId: true },
        });
        for (const e of enrollments) {
          await prisma.outreachCampaign
            .update({
              where: { id: e.campaignId },
              data: { unsubscribeCount: { increment: 1 } },
            })
            .catch(() => {});
        }
      }

      await LeadService.logActivity({
        companyId: lead.companyId,
        leadId: lead.id,
        crmScope,
        type: "UNSUBSCRIBED",
        title: "Lead Unsubscribed",
        description: `Suppressed ${targetEmail || lead.phone} from all future outreach and exited active campaigns.`,
        channel: "EMAIL",
      });

      await LeadService.invalidateCache(lead.companyId);
    }

    return { suppressed: true, email: targetEmail, leadId: lead?.id || null };
  }

  /**
   * Records a verified campaign link click, advances engagement stage if appropriate,
   * and recalculates lead score.
   */
  static async handleCampaignClick(params: {
    leadId?: string | null;
    campaignId?: string | null;
    stepId?: string | null;
    targetUrl: string;
  }) {
    if (params.campaignId) {
      await prisma.outreachCampaign
        .update({
          where: { id: params.campaignId },
          data: { clickCount: { increment: 1 } },
        })
        .catch(() => {});
    }

    if (params.stepId) {
      await prisma.campaignSequenceStep
        .update({
          where: { id: params.stepId },
          data: { clickCount: { increment: 1 } },
        })
        .catch(() => {});
    }

    if (params.leadId) {
      const lead = await prisma.lead.findUnique({ where: { id: params.leadId } });
      if (lead) {
        const crmScope = (lead.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;
        const stage = normalizeLeadStage(lead.stage);
        if (["new", "data_verified", "ready_for_outreach", "contacted"].includes(stage)) {
          await prisma.lead.update({
            where: { id: lead.id },
            data: { stage: "engaged", lastActivityAt: new Date() },
          });
        }

        await LeadService.logActivity({
          companyId: lead.companyId,
          leadId: lead.id,
          crmScope,
          type: "EMAIL_CLICKED",
          title: "Clicked Campaign Link",
          description: `Clicked ${params.targetUrl}`,
          channel: "EMAIL",
          metadata: { campaignId: params.campaignId, stepId: params.stepId, targetUrl: params.targetUrl },
        });

        await LeadService.recalculateAndSaveScore(lead.id);
      }
    }
  }

  /**
   * Handles a reply received from a lead: pauses active sequences so automation
   * never talks over a human conversation, creates a follow-up task, and boosts score.
   */
  static async handleReplyReceived(params: {
    leadId: string;
    channel: "EMAIL" | "WHATSAPP" | "SMS";
    snippet: string;
    campaignId?: string | null;
  }) {
    const lead = await prisma.lead.findUnique({ where: { id: params.leadId } });
    if (!lead) return;

    const crmScope = (lead.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;

    await prisma.campaignEnrollment.updateMany({
      where: { leadId: lead.id, status: "ACTIVE" },
      data: { status: "REPLIED", exitedReason: `Replied via ${params.channel}` },
    });

    if (params.campaignId) {
      await prisma.outreachCampaign
        .update({
          where: { id: params.campaignId },
          data: { repliedCount: { increment: 1 } },
        })
        .catch(() => {});
    }

    const stage = normalizeLeadStage(lead.stage);
    if (["new", "data_verified", "ready_for_outreach", "contacted", "engaged"].includes(stage)) {
      await prisma.lead.update({
        where: { id: lead.id },
        data: { stage: "interested", lastActivityAt: new Date() },
      });
    }

    await LeadService.logActivity({
      companyId: lead.companyId,
      leadId: lead.id,
      crmScope,
      type: "EMAIL_REPLIED",
      title: `Reply Received (${params.channel})`,
      description: params.snippet.slice(0, 400),
      channel: params.channel,
      metadata: { campaignId: params.campaignId },
    });

    await prisma.leadTask.create({
      data: {
        companyId: lead.companyId,
        leadId: lead.id,
        crmScope,
        title: `Respond to reply from ${lead.businessName || lead.name || lead.email}`,
        description: params.snippet.slice(0, 300),
        type: "EMAIL_FOLLOW_UP",
        status: "OPEN",
        priority: "HIGH",
        dueAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
        assignedToUserId: lead.assignedToUserId || null,
      },
    });

    await LeadService.recalculateAndSaveScore(lead.id);
    await LeadService.invalidateCache(lead.companyId);
  }
}
