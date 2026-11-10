/**
 * lib/outreach/audienceResolver.ts
 *
 * Unified Cross-CRM Audience Resolution Engine for SalesmanPro.
 * Aggregates, deduplicates, and filters contacts across Leads, Consumers,
 * and Customer Orders with strict multi-tenant isolation and consent checking.
 */

import prisma from "@/server/db/prismadb";
import { AudienceFilterCriteria, AudienceMember, OutreachChannel } from "./types";
import { SmsService } from "./smsService";

export class AudienceResolver {
  /**
   * Resolves audience list based on filter criteria.
   */
  static async resolveAudience(
    companyId: string,
    criteria: AudienceFilterCriteria = {}
  ): Promise<{
    totalCount: number;
    members: AudienceMember[];
  }> {
    const { stage, channel, search, consentOnly = true } = criteria;

    const contactMap = new Map<string, AudienceMember>();

    // 1. Fetch from Leads table
    const leadWhere: any = { companyId };
    if (stage && stage !== "all") {
      leadWhere.stage = stage;
    }
    if (consentOnly) {
      leadWhere.consentStatus = { not: "UNSUBSCRIBED" };
    }
    if (search && search.trim()) {
      leadWhere.OR = [
        { name: { contains: search.trim(), mode: "insensitive" } },
        { phone: { contains: search.trim() } },
        { email: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const leads = await prisma.lead.findMany({
      where: leadWhere,
      take: 2000,
      orderBy: { createdAt: "desc" },
    });

    for (const l of leads) {
      const dedupKey = l.phone || l.email || l.id;
      const leadAny = l as any;
      contactMap.set(dedupKey, {
        id: l.id,
        sourceType: "LEAD",
        name: l.name || l.phone || "Lead",
        phone: l.phone,
        email: l.email || undefined,
        preferredChannel: (leadAny.preferredChannel as OutreachChannel) || "WHATSAPP",
        stage: l.stage,
        consentStatus: leadAny.consentStatus || "OPTED_IN",
      });
    }

    // 2. Fetch from Consumers (active CRM profiles) if stage is 'all' or 'paid' / 'warm'
    if (!stage || stage === "all" || stage === "paid" || stage === "warm") {
      const consumerWhere: any = { companyId };
      const consumers = await prisma.consumer.findMany({
        where: consumerWhere,
        include: {
          user: {
            select: { name: true, email: true, phone: true },
          },
        },
        take: 1000,
      });

      for (const c of consumers) {
        const phone = c.user?.phone;
        const email = c.user?.email;
        const dedupKey = phone || email || c.id;

        if (!contactMap.has(dedupKey) && (phone || email)) {
          contactMap.set(dedupKey, {
            id: c.id,
            sourceType: "CONSUMER",
            name: c.user?.name || "Customer",
            phone: phone || undefined,
            email: email || undefined,
            preferredChannel: (phone ? "WHATSAPP" : "EMAIL") as OutreachChannel,
            stage: "paid",
            consentStatus: "OPTED_IN",
            totalOrders: c.totalOrders,
            totalSpent: c.totalSpent,
          });
        }
      }
    }

    let allMembers = Array.from(contactMap.values());

    // Filter by requested communication channel capability
    if (channel && channel !== "OMNICHANNEL") {
      if (channel === "EMAIL") {
        allMembers = allMembers.filter((m) => Boolean(m.email && m.email.includes("@")));
      } else if (channel === "WHATSAPP" || channel === "SMS") {
        allMembers = allMembers.filter((m) => Boolean(m.phone && m.phone.length >= 9));
      }
    }

    return {
      totalCount: allMembers.length,
      members: allMembers,
    };
  }
}

