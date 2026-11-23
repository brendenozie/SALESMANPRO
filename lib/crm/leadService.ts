/**
 * lib/crm/leadService.ts
 *
 * Core multi-tenant, scope-aware Lead & CRM Service for SalesmanPro.
 * Enforces strict separation between:
 * - PLATFORM scope (SalesmanPro Acquisition CRM, attached to Ghuba Company ID for Super Admin)
 * - STORE scope (Store-level CRM for individual stores, including Ghuba's own store leads)
 */

import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import {
  CrmScope,
  getStageQueryValues,
  LeadViewKey,
  normalizeLeadStage,
  PIPELINE_STAGES,
} from "./constants";
import { calculateExplainableLeadScore, validateEmailAddress } from "./leadScoring";

export interface LeadQueryParams {
  companyId: string;
  crmScope: CrmScope;
  view?: LeadViewKey | string;
  stage?: string;
  search?: string;
  businessType?: string;
  source?: string;
  city?: string;
  scoreTier?: string;
  assignedToUserId?: string;
  tag?: string;
  sortBy?: "createdAt" | "leadScore" | "lastActivityAt" | "nextFollowUpAt" | "name";
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export class LeadService {
  static async invalidateCache(companyId: string) {
    try {
      await Promise.all([
        cacheDel(`tenant:${companyId}:leads:*`),
        cacheDel(`admin:leads:*`),
      ]);
    } catch {
      // Non-fatal
    }
  }

  /**
   * Builds a strictly tenant-isolated and scope-isolated Prisma `where` filter.
   * For backwards compatibility with pre-migration records that may have `crmScope` unset,
   * PLATFORM scope matches `{ crmScope: "PLATFORM" }` and STORE scope excludes PLATFORM.
   */
  static buildScopeWhere(companyId: string, crmScope: CrmScope): Record<string, any> {
    if (crmScope === "PLATFORM") {
      return { companyId, crmScope: "PLATFORM" };
    }
    return {
      companyId,
      crmScope: { not: "PLATFORM" },
    };
  }

  static buildViewWhere(
    companyId: string,
    crmScope: CrmScope,
    params: Partial<LeadQueryParams>
  ): Record<string, any> {
    const base: Record<string, any> = this.buildScopeWhere(companyId, crmScope);
    const view = (params.view || "all") as LeadViewKey;
    const now = new Date();

    if (view === "archived") {
      base.archivedAt = { not: null };
    } else {
      base.OR_ARCHIVE_GUARD = undefined;
      // Exclude archived records from non-archived views
      base.AND = [{ OR: [{ archivedAt: null }, { archivedAt: { isSet: false } }] }];
    }

    switch (view) {
      case "new":
        base.stage = { in: getStageQueryValues("new") };
        break;
      case "uncontacted":
        base.AND.push({
          OR: [{ lastMessageAt: null }, { lastMessageAt: { isSet: false } }],
        });
        base.automationStatus = { not: "sent" };
        base.doNotContact = { not: true };
        base.consentStatus = { not: "UNSUBSCRIBED" };
        break;
      case "contacted":
        base.AND.push({
          OR: [
            { stage: { in: getStageQueryValues("contacted") } },
            { lastMessageAt: { not: null } },
            { automationStatus: "sent" },
          ],
        });
        break;
      case "engaged":
        base.stage = { in: getStageQueryValues("engaged") };
        break;
      case "qualified":
        base.stage = { in: getStageQueryValues("qualified") };
        break;
      case "interested":
        base.stage = { in: getStageQueryValues("interested") };
        break;
      case "demo_requested":
        base.stage = { in: getStageQueryValues("demo_requested") };
        break;
      case "trial":
        base.stage = { in: ["trial_registration", "onboarding"] };
        break;
      case "follow_up_due":
        base.nextFollowUpAt = { lte: now };
        base.stage = { notIn: ["converted", "active_customer", "paid", "lost", "do_not_contact"] };
        break;
      case "conversion_pending":
        base.stage = { in: ["interested", "hot", "demo_requested", "trial_registration", "onboarding"] };
        base.AND.push({ OR: [{ convertedAt: null }, { convertedAt: { isSet: false } }] });
        break;
      case "converted":
        base.AND.push({
          OR: [
            { stage: { in: ["converted", "active_customer", "paid"] } },
            { convertedAt: { not: null } },
          ],
        });
        break;
      case "lost":
        base.stage = "lost";
        break;
      case "unsubscribed":
        base.consentStatus = "UNSUBSCRIBED";
        break;
      case "do_not_contact":
        base.AND.push({
          OR: [{ doNotContact: true }, { stage: "do_not_contact" }],
        });
        break;
      case "invalid_contact":
        base.AND.push({
          OR: [
            { emailValid: false },
            { email: null },
            { email: "" },
          ],
        });
        break;
      default:
        break;
    }

    if (params.stage && params.stage !== "all") {
      base.stage = { in: getStageQueryValues(params.stage) };
    }
    if (params.businessType && params.businessType !== "all") {
      base.businessType = { contains: params.businessType, mode: "insensitive" };
    }
    if (params.source && params.source !== "all") {
      base.source = params.source;
    }
    if (params.city && params.city !== "all") {
      base.AND = base.AND || [];
      base.AND.push({
        OR: [
          { city: { contains: params.city, mode: "insensitive" } },
          { location: { contains: params.city, mode: "insensitive" } },
        ],
      });
    }
    if (params.scoreTier && params.scoreTier !== "all") {
      base.scoreTier = params.scoreTier;
    }
    if (params.assignedToUserId && params.assignedToUserId !== "all") {
      base.assignedToUserId = params.assignedToUserId;
    }
    if (params.tag && params.tag !== "all") {
      base.AND = base.AND || [];
      base.AND.push({
        OR: [{ tag: params.tag }, { tags: { has: params.tag } }],
      });
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      base.AND = base.AND || [];
      base.AND.push({
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { businessName: { contains: q, mode: "insensitive" } },
          { contactName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
          { city: { contains: q, mode: "insensitive" } },
          { businessType: { contains: q, mode: "insensitive" } },
        ],
      });
    }

    delete base.OR_ARCHIVE_GUARD;
    return base;
  }

  static async listLeads(params: LeadQueryParams) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(200, Math.max(1, params.limit || 25));
    const skip = (page - 1) * limit;
    const where = this.buildViewWhere(params.companyId, params.crmScope, params);

    const sortField = params.sortBy || "createdAt";
    const sortDir = params.sortOrder || "desc";

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        orderBy: { [sortField]: sortDir },
        skip,
        take: limit,
        include: {
          _count: {
            select: {
              activities: true,
              tasks: { where: { status: { in: ["OPEN", "IN_PROGRESS"] } } },
              outreachLogs: true,
              enrollments: { where: { status: "ACTIVE" } },
            },
          },
        },
      }),
      prisma.lead.count({ where }),
    ]);

    return {
      leads,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  static async getLeadProfile(id: string, companyId: string, crmScope: CrmScope) {
    const scopeWhere = this.buildScopeWhere(companyId, crmScope);
    const lead = await prisma.lead.findFirst({
      where: { id, ...scopeWhere },
      include: {
        activities: { orderBy: { createdAt: "desc" }, take: 100 },
        tasks: { orderBy: [{ status: "asc" }, { dueAt: "asc" }], take: 50 },
        conversations: { orderBy: { createdAt: "desc" }, take: 50 },
        outreachLogs: {
          orderBy: { createdAt: "desc" },
          take: 50,
          include: { campaign: { select: { id: true, name: true } } },
        },
        enrollments: {
          orderBy: { enrolledAt: "desc" },
          include: { campaign: { select: { id: true, name: true, status: true, channel: true } } },
        },
        deals: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!lead) return null;

    // Ensure scoreBreakdown is always up-to-date & explainable
    const clickCount = lead.activities.filter((a) => a.type === "EMAIL_CLICKED").length;
    const replyCount = lead.activities.filter((a) => a.type === "EMAIL_REPLIED").length;
    const demoRequested =
      lead.stage === "demo_requested" ||
      lead.activities.some((a) => a.type === "DEMO_REQUESTED");

    const computed = calculateExplainableLeadScore({
      ...lead,
      clickCount,
      replyCount,
      demoRequested,
      inboundMessagesCount: lead.conversations.filter((c) => c.direction === "in").length,
    });

    return {
      ...lead,
      computedScore: computed,
    };
  }

  static async logActivity(params: {
    companyId: string;
    leadId: string;
    crmScope: CrmScope;
    type: string;
    title: string;
    description?: string;
    channel?: string;
    actorUserId?: string;
    actorName?: string;
    metadata?: Record<string, any>;
  }) {
    const activity = await prisma.leadActivity.create({
      data: {
        companyId: params.companyId,
        leadId: params.leadId,
        crmScope: params.crmScope,
        type: params.type,
        title: params.title,
        description: params.description || null,
        channel: params.channel || "INTERNAL",
        actorUserId: params.actorUserId || null,
        actorName: params.actorName || null,
        metadata: params.metadata || undefined,
      },
    });

    await prisma.lead
      .update({
        where: { id: params.leadId },
        data: { lastActivityAt: new Date() },
      })
      .catch(() => {});

    return activity;
  }

  static async recalculateAndSaveScore(leadId: string) {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        activities: {
          where: { type: { in: ["EMAIL_CLICKED", "EMAIL_REPLIED", "DEMO_REQUESTED"] } },
          select: { type: true },
        },
        conversations: {
          where: { direction: "in" },
          select: { id: true },
        },
      },
    });
    if (!lead) return null;

    const scored = calculateExplainableLeadScore({
      ...lead,
      clickCount: lead.activities.filter((a) => a.type === "EMAIL_CLICKED").length,
      replyCount: lead.activities.filter((a) => a.type === "EMAIL_REPLIED").length,
      demoRequested:
        lead.stage === "demo_requested" ||
        lead.activities.some((a) => a.type === "DEMO_REQUESTED"),
      inboundMessagesCount: lead.conversations.length,
    });

    return prisma.lead.update({
      where: { id: leadId },
      data: {
        leadScore: scored.score,
        scoreTier: scored.tier,
        scoreBreakdown: scored.factors as any,
        emailValid: scored.emailValid,
        emailValidationNote: scored.emailValidationNote || null,
      },
    });
  }

  /**
   * Comprehensive, real-data CRM Dashboard Analytics & Data Quality Report.
   * Never fabricates metrics; distinguishes unavailable metrics as `null` rather than `0`.
   */
  static async getDashboardAnalytics(companyId: string, crmScope: CrmScope) {
    const scopeWhere = this.buildScopeWhere(companyId, crmScope);

    const [leads, outreachLogs, campaigns, openTasksCount] = await Promise.all([
      prisma.lead.findMany({
        where: scopeWhere,
        select: {
          id: true,
          name: true,
          businessName: true,
          email: true,
          phone: true,
          city: true,
          location: true,
          businessType: true,
          source: true,
          stage: true,
          consentStatus: true,
          doNotContact: true,
          emailValid: true,
          leadScore: true,
          scoreTier: true,
          lastMessageAt: true,
          nextFollowUpAt: true,
          automationStatus: true,
          convertedAt: true,
          convertedUserId: true,
          convertedCompanyId: true,
          onboardingStatus: true,
          assignedToUserId: true,
          archivedAt: true,
          createdAt: true,
        },
      }),
      prisma.outreachMessageLog.findMany({
        where: { companyId },
        select: {
          channel: true,
          status: true,
          direction: true,
          costEstimate: true,
          leadId: true,
          campaignId: true,
          createdAt: true,
        },
      }),
      prisma.outreachCampaign.findMany({
        where: crmScope === "PLATFORM" ? { companyId, crmScope: "PLATFORM" } : { companyId, crmScope: { not: "PLATFORM" } },
        select: {
          id: true,
          name: true,
          status: true,
          channel: true,
          totalRecipients: true,
          sentCount: true,
          deliveredCount: true,
          openCount: true,
          clickCount: true,
          repliedCount: true,
          bounceCount: true,
          unsubscribeCount: true,
          convertedCount: true,
          failedCount: true,
          estimatedCommCost: true,
        },
      }),
      prisma.leadTask.count({
        where: { companyId, crmScope, status: { in: ["OPEN", "IN_PROGRESS"] } },
      }),
    ]);

    const now = new Date();
    const activeLeads = leads.filter((l) => !l.archivedAt);
    const totalLeads = activeLeads.length;

    const stageCounts: Record<string, number> = {};
    const sourceCounts: Record<string, { total: number; converted: number }> = {};
    const categoryCounts: Record<string, { total: number; converted: number }> = {};
    const scoreTierCounts: Record<string, number> = {
      LOW: 0,
      DEVELOPING: 0,
      ENGAGED: 0,
      QUALIFIED: 0,
      HIGH_INTENT: 0,
    };

    let validEmailCount = 0;
    let missingEmailCount = 0;
    let invalidEmailCount = 0;
    let validPhoneCount = 0;
    let hasBusinessTypeCount = 0;
    let hasCityCount = 0;
    let contactedCount = 0;
    let uncontactedCount = 0;
    let followUpDueCount = 0;
    let unsubscribedCount = 0;
    let doNotContactCount = 0;
    let convertedCount = 0;
    let activeConvertedCount = 0;
    let onboardingInProgressCount = 0;
    let trialCount = 0;
    let demoRequestedCount = 0;

    const emailFrequency = new Map<string, number>();
    const phoneFrequency = new Map<string, number>();

    for (const l of activeLeads) {
      const normStage = normalizeLeadStage(l.stage);
      stageCounts[normStage] = (stageCounts[normStage] || 0) + 1;

      const src = l.source || "IMPORTED";
      if (!sourceCounts[src]) sourceCounts[src] = { total: 0, converted: 0 };
      sourceCounts[src].total++;

      const cat = l.businessType || "Uncategorized";
      if (!categoryCounts[cat]) categoryCounts[cat] = { total: 0, converted: 0 };
      categoryCounts[cat].total++;

      scoreTierCounts[l.scoreTier || "LOW"] = (scoreTierCounts[l.scoreTier || "LOW"] || 0) + 1;

      const emailCheck = validateEmailAddress(l.email);
      if (!l.email || !l.email.trim()) {
        missingEmailCount++;
      } else if (emailCheck.valid) {
        validEmailCount++;
        const em = l.email.trim().toLowerCase();
        emailFrequency.set(em, (emailFrequency.get(em) || 0) + 1);
      } else {
        invalidEmailCount++;
      }

      if (l.phone && l.phone.replace(/\D/g, "").length >= 9) {
        validPhoneCount++;
        const normP = l.phone.replace(/\D/g, "").slice(-9);
        phoneFrequency.set(normP, (phoneFrequency.get(normP) || 0) + 1);
      }

      if (l.businessType && l.businessType.trim()) hasBusinessTypeCount++;
      if ((l.city && l.city.trim()) || (l.location && l.location.trim())) hasCityCount++;

      if (l.lastMessageAt || l.automationStatus === "sent" || normStage === "contacted") {
        contactedCount++;
      } else if (!l.doNotContact && l.consentStatus !== "UNSUBSCRIBED") {
        uncontactedCount++;
      }

      if (l.nextFollowUpAt && new Date(l.nextFollowUpAt) <= now && !["converted", "active_customer", "lost", "do_not_contact"].includes(normStage)) {
        followUpDueCount++;
      }
      if (l.consentStatus === "UNSUBSCRIBED") unsubscribedCount++;
      if (l.doNotContact || normStage === "do_not_contact") doNotContactCount++;

      if (l.convertedAt || normStage === "converted" || normStage === "active_customer") {
        convertedCount++;
        sourceCounts[src].converted++;
        categoryCounts[cat].converted++;
      }
      if (normStage === "active_customer") activeConvertedCount++;
      if (normStage === "onboarding" || l.onboardingStatus === "IN_PROGRESS") onboardingInProgressCount++;
      if (normStage === "trial_registration") trialCount++;
      if (normStage === "demo_requested") demoRequestedCount++;
    }

    let duplicateEmails = 0;
    for (const [, c] of emailFrequency) if (c > 1) duplicateEmails += c - 1;
    let duplicatePhones = 0;
    for (const [, c] of phoneFrequency) if (c > 1) duplicatePhones += c - 1;

    // Calculate real Data Quality Score (0-100)
    const emailPct = totalLeads > 0 ? validEmailCount / totalLeads : 0;
    const phonePct = totalLeads > 0 ? validPhoneCount / totalLeads : 0;
    const bizPct = totalLeads > 0 ? hasBusinessTypeCount / totalLeads : 0;
    const cityPct = totalLeads > 0 ? hasCityCount / totalLeads : 0;
    const dedupPct = totalLeads > 0 ? Math.max(0, 1 - (duplicateEmails + duplicatePhones) / totalLeads) : 1;
    const dataQualityScore =
      totalLeads === 0
        ? 0
        : Math.round(emailPct * 35 + phonePct * 20 + bizPct * 20 + cityPct * 15 + dedupPct * 10);

    // Email & Campaign metrics (distinguishing unavailable / no-data from 0)
    const emailLogs = outreachLogs.filter((l) => l.channel === "EMAIL" && l.direction === "OUTBOUND");
    const emailSent = emailLogs.filter((l) => ["SENT", "ACCEPTED", "DELIVERED", "READ", "REPLIED"].includes(l.status)).length;
    const emailDelivered = emailLogs.filter((l) => ["DELIVERED", "READ", "REPLIED"].includes(l.status)).length;
    const emailReplied = emailLogs.filter((l) => l.status === "REPLIED").length;
    const totalClicks = campaigns.reduce((s, c) => s + (c.clickCount || 0), 0);
    const totalOpens = campaigns.reduce((s, c) => s + (c.openCount || 0), 0);
    const totalCampaignSent = campaigns.reduce((s, c) => s + (c.sentCount || 0), 0);
    const totalCommCost = outreachLogs.reduce((s, l) => s + (l.costEstimate || 0), 0);

    const eligibleForEmail = activeLeads.filter(
      (l) =>
        validateEmailAddress(l.email).valid &&
        !l.doNotContact &&
        l.consentStatus !== "UNSUBSCRIBED" &&
        !l.convertedAt &&
        !["converted", "active_customer", "lost", "do_not_contact"].includes(normalizeLeadStage(l.stage))
    ).length;

    return {
      overview: {
        totalLeads,
        newLeads: stageCounts["new"] || 0,
        qualifiedLeads: stageCounts["qualified"] || 0,
        contactedLeads: contactedCount,
        uncontactedLeads: uncontactedCount,
        engagedLeads: stageCounts["engaged"] || 0,
        interestedLeads: stageCounts["interested"] || 0,
        demoRequests: demoRequestedCount,
        trialUsers: trialCount,
        onboardingInProgress: onboardingInProgressCount,
        convertedLeads: convertedCount,
        activeConvertedAccounts: activeConvertedCount,
        lostLeads: stageCounts["lost"] || 0,
        followUpDue: followUpDueCount,
        openTasks: openTasksCount,
        unsubscribedLeads: unsubscribedCount,
        doNotContactLeads: doNotContactCount,
        invalidContactLeads: missingEmailCount + invalidEmailCount,
        eligibleForEmail,
        conversionRate: totalLeads > 0 ? Number(((convertedCount / totalLeads) * 100).toFixed(2)) : null,
      },
      engagement: {
        emailsSent: emailSent,
        emailsDelivered: emailDelivered,
        deliveryRate: emailSent > 0 ? Number(((emailDelivered / emailSent) * 100).toFixed(1)) : null,
        openRate: totalCampaignSent > 0 && totalOpens > 0 ? Number(((totalOpens / totalCampaignSent) * 100).toFixed(1)) : null,
        clickThroughRate: emailSent > 0 ? Number(((totalClicks / emailSent) * 100).toFixed(2)) : null,
        replyRate: emailSent > 0 ? Number(((emailReplied / emailSent) * 100).toFixed(2)) : null,
        unsubscribeRate: totalLeads > 0 ? Number(((unsubscribedCount / totalLeads) * 100).toFixed(2)) : null,
        costPerAcquisition: convertedCount > 0 && totalCommCost > 0 ? Number((totalCommCost / convertedCount).toFixed(2)) : null,
        totalCommCost,
      },
      dataQuality: {
        score: dataQualityScore,
        validEmailCount,
        missingEmailCount,
        invalidEmailCount,
        validPhoneCount,
        hasBusinessTypeCount,
        hasCityCount,
        duplicateEmails,
        duplicatePhones,
        recommendations: [
          ...(invalidEmailCount > 0 ? [`Review and fix or suppress ${invalidEmailCount} malformed email address(es) before sending.`] : []),
          ...(duplicateEmails > 0 ? [`Review ${duplicateEmails} duplicate email record(s) for safe deduplication.`] : []),
          ...(hasBusinessTypeCount < totalLeads * 0.5 && totalLeads > 0
            ? [`${totalLeads - hasBusinessTypeCount} leads lack a business category — use neutral messaging or enrich categories before vertical targeting.`]
            : []),
          ...(hasCityCount < totalLeads * 0.5 && totalLeads > 0
            ? [`${totalLeads - hasCityCount} leads lack city/location data — enrich during onboarding or form capture.`]
            : []),
        ],
      },
      pipelineStages: PIPELINE_STAGES.map((s) => ({
        key: s.key,
        label: s.label,
        group: s.group,
        color: s.color,
        count: stageCounts[s.key] || 0,
      })),
      scoreDistribution: scoreTierCounts,
      bySource: Object.entries(sourceCounts)
        .map(([source, data]) => ({
          source,
          total: data.total,
          converted: data.converted,
          conversionRate: data.total > 0 ? Number(((data.converted / data.total) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.total - a.total),
      byCategory: Object.entries(categoryCounts)
        .map(([category, data]) => ({
          category,
          total: data.total,
          converted: data.converted,
          conversionRate: data.total > 0 ? Number(((data.converted / data.total) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 15),
      campaigns,
    };
  }
}
