/**
 * app/api/admin/leads/sent/route.ts
 *
 * Unified "View All Sent Leads" API for SalesmanPro Platform CRM & Store CRM.
 * Aggregates:
 * 1. All durable outbound dispatches in `OutreachMessageLog` (Email, WhatsApp, SMS)
 * 2. All historical legacy sent leads (`automationStatus = "sent"` or `lastPingAt != null`)
 *    so Super Admin can inspect ALL 155+ previously sent leads alongside every new campaign send.
 *
 * Supports filtering by channel, status, source (all | logs | legacy), search, pagination, and CSV export.
 */

import prisma from "@/server/db/prismadb";
import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCrmScope } from "@/lib/crm/constants";
import { LeadService } from "@/lib/crm/leadService";

export interface UnifiedSentLeadRecord {
  id: string;
  recordType: "OUTREACH_LOG" | "LEGACY_AUTOMATION";
  leadId: string | null;
  leadName: string;
  recipient: string;
  email: string | null;
  phone: string | null;
  stage: string;
  channel: string;
  status: string;
  provider: string;
  campaignId: string | null;
  campaignName: string | null;
  scriptVersion: string | null;
  subject: string | null;
  messagePreview: string | null;
  sentAt: string;
  repliedAt: string | null;
  errorMessage: string | null;
}

function cleanDisplayName(name?: string | null, fallback?: string | null): string {
  const raw = (name || "").trim();
  if (!raw || raw.toLowerCase() === "undefined" || raw.toLowerCase() === "null") {
    return fallback || "Unnamed Lead";
  }
  return raw;
}

export const GET = withApiHandler(
  async (req, context) => {
    const authCompanyId = context.companyId;
    if (!authCompanyId) {
      return formatResponse(false, null, "Authorized company context is required", 400);
    }

    const { searchParams } = new URL(req.url);
    const scopeRes = resolveAuthorizedCrmScope({
      requestedScope: searchParams.get("scope"),
      userRole: context.user?.role,
      companyId: authCompanyId,
    });
    if (scopeRes.forbidden) {
      return formatResponse(
        false,
        null,
        "Forbidden: Only Super Admin can view Platform sent leads.",
        403
      );
    }

    const channelFilter = (searchParams.get("channel") || "ALL").toUpperCase();
    const statusFilter = (searchParams.get("status") || "ALL").toUpperCase();
    const sourceFilter = (searchParams.get("source") || "ALL").toUpperCase(); // ALL | LOGS | LEGACY
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const format = (searchParams.get("format") || "json").toLowerCase();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "25", 10) || 25));

    const scopeWhere = LeadService.buildScopeWhere(
      scopeRes.effectiveCompanyId,
      scopeRes.scope
    );

    // 1. Fetch durable OutreachMessageLog entries for this company/scope
    const [logs, legacyLeads] = await Promise.all([
      sourceFilter === "LEGACY"
        ? Promise.resolve([])
        : prisma.outreachMessageLog.findMany({
            where: {
              companyId: scopeRes.effectiveCompanyId,
              direction: "OUTBOUND",
            },
            orderBy: { createdAt: "desc" },
            take: 1500,
            include: {
              lead: {
                select: {
                  id: true,
                  name: true,
                  businessName: true,
                  email: true,
                  phone: true,
                  stage: true,
                  crmScope: true,
                },
              },
              campaign: {
                select: { id: true, name: true, crmScope: true },
              },
            },
          }),
      sourceFilter === "LOGS"
        ? Promise.resolve([])
        : prisma.lead.findMany({
            where: {
              ...scopeWhere,
              OR: [
                { automationStatus: "sent" },
                { lastPingAt: { not: null } },
                { lastMessageAt: { not: null } },
              ],
            },
            orderBy: [{ lastPingAt: "desc" }, { lastMessageAt: "desc" }, { createdAt: "desc" }],
            take: 1500,
            select: {
              id: true,
              name: true,
              businessName: true,
              email: true,
              phone: true,
              stage: true,
              preferredChannel: true,
              automationStatus: true,
              lastPingAt: true,
              lastMessageAt: true,
              scriptVersion: true,
              createdAt: true,
            },
          }),
    ]);

    const unified: UnifiedSentLeadRecord[] = [];
    const loggedLeadIds = new Set<string>();

    // Map durable outreach logs (strictly matching crmScope)
    for (const log of logs) {
      const logScope =
        log.lead?.crmScope || log.campaign?.crmScope || "STORE";
      if (scopeRes.scope === "PLATFORM" && logScope !== "PLATFORM") continue;
      if (scopeRes.scope === "STORE" && logScope === "PLATFORM") continue;

      if (log.leadId) loggedLeadIds.add(log.leadId);

      unified.push({
        id: log.id,
        recordType: "OUTREACH_LOG",
        leadId: log.leadId || null,
        leadName: cleanDisplayName(
          log.lead?.businessName || log.lead?.name || log.recipientName,
          log.recipient
        ),
        recipient: log.recipient,
        email: log.lead?.email || (log.channel === "EMAIL" ? log.recipient : null),
        phone: log.lead?.phone || (log.channel !== "EMAIL" ? log.recipient : null),
        stage: log.lead?.stage || "contacted",
        channel: log.channel,
        status: log.status,
        provider: log.provider,
        campaignId: log.campaignId || null,
        campaignName: log.campaign?.name || "Direct Send",
        scriptVersion: null,
        subject: log.contentSubject || null,
        messagePreview: log.contentBody ? log.contentBody.slice(0, 140) : null,
        sentAt: (log.sentAt || log.createdAt).toISOString(),
        repliedAt: log.repliedAt ? log.repliedAt.toISOString() : null,
        errorMessage: log.errorMessage || null,
      });
    }

    // Map legacy sent leads not already represented in OutreachMessageLog
    for (const lead of legacyLeads) {
      if (loggedLeadIds.has(lead.id)) continue;
      const recipient = lead.email || lead.phone || "Unknown";
      unified.push({
        id: `legacy_${lead.id}`,
        recordType: "LEGACY_AUTOMATION",
        leadId: lead.id,
        leadName: cleanDisplayName(lead.businessName || lead.name, recipient),
        recipient,
        email: lead.email || null,
        phone: lead.phone || null,
        stage: lead.stage || "contacted",
        channel: lead.scriptVersion ? "LEGACY_AUTOMATION" : lead.preferredChannel || "EMAIL",
        status: lead.automationStatus === "failed" ? "FAILED" : "SENT",
        provider: lead.scriptVersion ? `LEGACY_SCRIPT_${lead.scriptVersion}` : "LEGACY_AUTOMATION",
        campaignId: null,
        campaignName: lead.scriptVersion
          ? `Legacy Outreach (Script ${lead.scriptVersion})`
          : "Previous Outreach",
        scriptVersion: lead.scriptVersion || null,
        subject: null,
        messagePreview: lead.scriptVersion
          ? `Sent via legacy outreach automation (Script ${lead.scriptVersion})`
          : "Previously contacted",
        sentAt: (lead.lastPingAt || lead.lastMessageAt || lead.createdAt).toISOString(),
        repliedAt: null,
        errorMessage: null,
      });
    }

    // Sort newest first
    unified.sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());

    // Compute summary before filtering
    const uniqueLeadIds = new Set(unified.map((u) => u.leadId || u.recipient));
    const summary = {
      totalRecords: unified.length,
      uniqueLeadsContacted: uniqueLeadIds.size,
      deliveredOrSent: unified.filter((u) =>
        ["SENT", "ACCEPTED", "DELIVERED", "READ", "REPLIED"].includes(u.status)
      ).length,
      repliedCount: unified.filter((u) => u.status === "REPLIED" || Boolean(u.repliedAt)).length,
      failedCount: unified.filter((u) => u.status === "FAILED").length,
      legacyCount: unified.filter((u) => u.recordType === "LEGACY_AUTOMATION").length,
      emailCount: unified.filter((u) => u.channel === "EMAIL").length,
      whatsappCount: unified.filter((u) => u.channel === "WHATSAPP").length,
      smsCount: unified.filter((u) => u.channel === "SMS").length,
    };

    // Apply filters
    const filtered = unified.filter((row) => {
      if (channelFilter !== "ALL" && row.channel !== channelFilter) return false;
      if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
      if (search) {
        const hay = `${row.leadName} ${row.recipient} ${row.email || ""} ${row.phone || ""} ${row.campaignName || ""} ${row.subject || ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    if (format === "csv") {
      const header = [
        "Lead Name",
        "Recipient",
        "Email",
        "Phone",
        "Channel",
        "Status",
        "Provider",
        "Campaign / Script",
        "Subject",
        "Sent At",
        "Replied At",
      ].join(",");
      const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csvRows = filtered.map((r) =>
        [
          r.leadName,
          r.recipient,
          r.email,
          r.phone,
          r.channel,
          r.status,
          r.provider,
          r.campaignName,
          r.subject,
          r.sentAt,
          r.repliedAt,
        ]
          .map(esc)
          .join(",")
      );
      return new NextResponse([header, ...csvRows].join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="salesmanpro-sent-leads-${scopeRes.scope.toLowerCase()}.csv"`,
        },
      });
    }

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return formatResponse(
      true,
      {
        crmScope: scopeRes.scope,
        summary,
        items,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
      "Sent leads retrieved successfully",
      200
    );
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view"], companyRecords: { leadId: "lead", campaignId: "outreachCampaign" } }
);
