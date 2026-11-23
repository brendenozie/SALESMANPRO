/**
 * lib/crm/campaignSafetyService.ts
 *
 * Pre-Send Verification, Deliverability Protection, and Controlled Rollout Gate.
 *
 * Enforces mandatory safety rules:
 * 1. Verifies sender gateway (flags personal/shared Gmail fallback and blocks bulk > 25 sends).
 * 2. Excludes unsubscribed, Do Not Contact, invalid emails, global/tenant EmailSuppression,
 *    already-converted leads, already-registered platform users, and duplicate recipients.
 * 3. Produces an auditable Pre-Send Confirmation Summary before any campaign launches.
 */

import prisma from "@/server/db/prismadb";
import { getActivePlatformGatewaySummary } from "@/lib/email/contextResolver";
import { CrmScope, normalizeLeadStage } from "./constants";
import { validateEmailAddress } from "./leadScoring";

export interface PreflightReport {
  campaignId: string;
  campaignName: string;
  crmScope: CrmScope;
  channel: string;
  status: string;
  sender: {
    provider: string;
    fromName: string;
    fromEmail: string;
    replyTo: string;
    isFallbackSharedGmail: boolean;
    verifiedDomainCount: number;
  };
  audience: {
    totalMatched: number;
    eligibleCount: number;
    excludedCount: number;
    exclusions: {
      unsubscribed: number;
      doNotContact: number;
      invalidEmail: number;
      suppressed: number;
      alreadyConverted: number;
      alreadyRegisteredUser: number;
      duplicateRecipient: number;
      alreadyEnrolled: number;
    };
  };
  limits: {
    dailySendLimit: number;
    batchSize: number;
    sendingWindow: string;
    timezone: string;
    estimatedDaysToComplete: number;
  };
  risks: Array<{ severity: "BLOCKER" | "WARNING" | "INFO"; code: string; message: string }>;
  canLaunchNow: boolean;
  recommendedFirstBatchSize: number;
  eligibleLeadIds: string[];
}

export class CampaignSafetyService {
  static async runPreflightCheck(campaignId: string, companyId: string): Promise<PreflightReport> {
    const campaign = await prisma.outreachCampaign.findFirst({
      where: { id: campaignId, companyId },
      include: {
        sequenceSteps: { where: { isActive: true }, orderBy: { stepOrder: "asc" } },
      },
    });

    if (!campaign) {
      throw new Error("Campaign not found");
    }

    const crmScope = (campaign.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;
    const filter = (campaign.audienceFilter as Record<string, any>) || {};

    // Build scope-isolated lead query
    const leadWhere: Record<string, any> =
      crmScope === "PLATFORM"
        ? { companyId, crmScope: "PLATFORM" }
        : { companyId, crmScope: { not: "PLATFORM" } };

    if (filter.stage && filter.stage !== "all") {
      leadWhere.stage = filter.stage;
    }
    if (filter.businessType && filter.businessType !== "all") {
      leadWhere.businessType = { contains: filter.businessType, mode: "insensitive" };
    }
    if (filter.city && filter.city !== "all") {
      leadWhere.city = { contains: filter.city, mode: "insensitive" };
    }
    if (filter.source && filter.source !== "all") {
      leadWhere.source = filter.source;
    }
    if (Array.isArray(filter.leadIds) && filter.leadIds.length > 0) {
      leadWhere.id = { in: filter.leadIds };
    }

    const [matchedLeads, suppressions, existingEnrollments, existingLogs, verifiedDomains] =
      await Promise.all([
        prisma.lead.findMany({
          where: leadWhere,
          select: {
            id: true,
            email: true,
            phone: true,
            name: true,
            stage: true,
            consentStatus: true,
            doNotContact: true,
            convertedAt: true,
            archivedAt: true,
            tags: true,
          },
          take: 5000,
        }),
        prisma.emailSuppression.findMany({
          where: { OR: [{ companyId: null }, { companyId }] },
          select: { email: true },
        }),
        prisma.campaignEnrollment.findMany({
          where: { campaignId },
          select: { leadId: true },
        }),
        prisma.outreachMessageLog.findMany({
          where: { campaignId },
          select: { recipient: true },
        }),
        prisma.emailDomain.count({
          where: { status: "VERIFIED", OR: [{ companyId: null }, { companyId }] },
        }),
      ]);

    const suppressedSet = new Set(suppressions.map((s) => s.email.toLowerCase()));
    const enrolledSet = new Set(existingEnrollments.map((e) => e.leadId));
    const alreadySentSet = new Set(existingLogs.map((l) => l.recipient.toLowerCase()));

    // For PLATFORM campaigns, check if any lead email already belongs to a registered User
    let registeredEmails = new Set<string>();
    if (crmScope === "PLATFORM" && campaign.channel === "EMAIL") {
      const candidateEmails = matchedLeads
        .map((l) => l.email?.trim().toLowerCase())
        .filter((e): e is string => Boolean(e && e.includes("@")));
      if (candidateEmails.length > 0) {
        const users = await prisma.user.findMany({
          where: { email: { in: candidateEmails.slice(0, 2000) } },
          select: { email: true },
        });
        registeredEmails = new Set(users.map((u) => (u.email || "").toLowerCase()));
      }
    }

    const exclusions = {
      unsubscribed: 0,
      doNotContact: 0,
      invalidEmail: 0,
      suppressed: 0,
      alreadyConverted: 0,
      alreadyRegisteredUser: 0,
      duplicateRecipient: 0,
      alreadyEnrolled: 0,
    };

    const seenRecipients = new Set<string>();
    const eligibleLeadIds: string[] = [];

    for (const lead of matchedLeads) {
      if (lead.archivedAt) continue;

      if (lead.consentStatus === "UNSUBSCRIBED") {
        exclusions.unsubscribed++;
        continue;
      }
      if (lead.doNotContact || normalizeLeadStage(lead.stage) === "do_not_contact") {
        exclusions.doNotContact++;
        continue;
      }
      if (
        lead.convertedAt ||
        ["converted", "active_customer", "paid"].includes(normalizeLeadStage(lead.stage))
      ) {
        exclusions.alreadyConverted++;
        continue;
      }
      if (enrolledSet.has(lead.id)) {
        exclusions.alreadyEnrolled++;
        continue;
      }

      if (campaign.channel === "EMAIL") {
        const emailCheck = validateEmailAddress(lead.email);
        if (!emailCheck.valid) {
          exclusions.invalidEmail++;
          continue;
        }
        const normEmail = lead.email!.trim().toLowerCase();
        if (suppressedSet.has(normEmail)) {
          exclusions.suppressed++;
          continue;
        }
        if (crmScope === "PLATFORM" && registeredEmails.has(normEmail)) {
          exclusions.alreadyRegisteredUser++;
          continue;
        }
        if (seenRecipients.has(normEmail) || alreadySentSet.has(normEmail)) {
          exclusions.duplicateRecipient++;
          continue;
        }
        seenRecipients.add(normEmail);
      } else {
        const phone = (lead.phone || "").replace(/\D/g, "");
        if (phone.length < 9) {
          exclusions.invalidEmail++;
          continue;
        }
        if (seenRecipients.has(phone) || alreadySentSet.has(lead.phone || "")) {
          exclusions.duplicateRecipient++;
          continue;
        }
        seenRecipients.add(phone);
      }

      eligibleLeadIds.push(lead.id);
    }

    const gateway = getActivePlatformGatewaySummary();
    const risks: PreflightReport["risks"] = [];

    if (campaign.channel === "EMAIL" && gateway.isFallbackSharedGmail) {
      risks.push({
        severity: eligibleLeadIds.length > 25 ? "BLOCKER" : "WARNING",
        code: "GMAIL_FALLBACK_SENDER",
        message: `Active email sender is personal/shared Gmail (${gateway.fromEmail} via smtp.gmail.com). Bulk acquisition sends (>25) are blocked until an official domain provider (AWS SES / Resend / custom SMTP on @salesmanpro.store) with SPF/DKIM/DMARC is activated.`,
      });
    }

    if (campaign.channel === "EMAIL" && verifiedDomains === 0) {
      risks.push({
        severity: "WARNING",
        code: "NO_VERIFIED_EMAIL_DOMAIN",
        message:
          "No verified EmailDomain record found in database. Verify SPF, DKIM, and DMARC records for salesmanpro.store before scaling beyond a small test batch.",
      });
    }

    if (eligibleLeadIds.length === 0) {
      risks.push({
        severity: "BLOCKER",
        code: "ZERO_ELIGIBLE_RECIPIENTS",
        message: "No eligible recipients match this campaign's criteria after safety exclusions.",
      });
    }

    if (exclusions.alreadyRegisteredUser > 0) {
      risks.push({
        severity: "INFO",
        code: "REGISTERED_USERS_EXCLUDED",
        message: `${exclusions.alreadyRegisteredUser} lead(s) already match registered SalesmanPro users and were automatically excluded.`,
      });
    }

    if (eligibleLeadIds.length > 100 && (campaign.dailySendLimit || 50) > 100) {
      risks.push({
        severity: "WARNING",
        code: "HIGH_DAILY_LIMIT",
        message: `Daily send limit (${campaign.dailySendLimit}) is high for initial domain warm-up. Recommend starting at 25–50/day and monitoring bounce & reply rates.`,
      });
    }

    const dailyLimit = Math.max(1, campaign.dailySendLimit || 50);
    const hasBlocker = risks.some((r) => r.severity === "BLOCKER");

    return {
      campaignId: campaign.id,
      campaignName: campaign.name,
      crmScope,
      channel: campaign.channel,
      status: campaign.status,
      sender: {
        provider: gateway.provider,
        fromName: gateway.fromName,
        fromEmail: gateway.fromEmail,
        replyTo: gateway.replyTo,
        isFallbackSharedGmail: gateway.isFallbackSharedGmail,
        verifiedDomainCount: verifiedDomains,
      },
      audience: {
        totalMatched: matchedLeads.length,
        eligibleCount: eligibleLeadIds.length,
        excludedCount: matchedLeads.length - eligibleLeadIds.length,
        exclusions,
      },
      limits: {
        dailySendLimit: dailyLimit,
        batchSize: campaign.batchSize || 25,
        sendingWindow: `${campaign.sendingWindowStart ?? 8}:00 - ${campaign.sendingWindowEnd ?? 18}:00`,
        timezone: campaign.timezone || "Africa/Nairobi",
        estimatedDaysToComplete: Math.max(1, Math.ceil(eligibleLeadIds.length / dailyLimit)),
      },
      risks,
      canLaunchNow: !hasBlocker,
      recommendedFirstBatchSize: Math.min(25, eligibleLeadIds.length),
      eligibleLeadIds,
    };
  }
}
