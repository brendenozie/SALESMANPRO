/**
 * app/api/super-admin/email/tenants/route.ts
 *
 * Super Admin Email Governance Control Plane:
 * - GET: Lists all tenants with email provider status, domain/identity counts,
 *        24h volume & bounce/complaint rates, and quota/pause state.
 * - PATCH: Updates per-tenant quotas, marketing gate, or sending pause kill-switch.
 */

import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateQuotaSchema = z.object({
  companyId: z.string().min(12),
  planTier: z.enum(["FREE", "STANDARD", "GROWTH", "ENTERPRISE"]).optional(),
  dailySendLimit: z.number().int().min(0).max(500000).optional(),
  monthlySendLimit: z.number().int().min(0).max(10000000).optional(),
  maxDomains: z.number().int().min(0).max(100).optional(),
  maxIdentities: z.number().int().min(0).max(500).optional(),
  marketingEnabled: z.boolean().optional(),
  sendingPaused: z.boolean().optional(),
  pauseReason: z.string().trim().max(300).optional().nullable(),
});

export const GET = withApiHandler(
  async (req: NextRequest) => {
    try {
      const url = new URL(req.url);
      const search = (url.searchParams.get("search") || "").trim();
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10) || 50));

      const where: any = {};
      if (search) {
        where.OR = [
          { name: { contains: search, mode: "insensitive" } },
          { slug: { contains: search, mode: "insensitive" } },
          { contactEmail: { contains: search, mode: "insensitive" } },
        ];
      }

      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const companies = await prisma.company.findMany({
        where,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          slug: true,
          contactEmail: true,
          emailTenantQuota: true,
          emailConfigurations: {
            where: { scope: "STORE" },
            take: 1,
            select: {
              provider: true,
              fromEmail: true,
              enabled: true,
              verified: true,
              verificationStatus: true,
            },
          },
          _count: {
            select: {
              emailDomains: true,
              emailIdentities: true,
            },
          },
        },
      });

      const companyIds = companies.map((c) => c.id);

      const recentLogs = companyIds.length
        ? await prisma.emailDeliveryLog.groupBy({
            by: ["companyId", "status"],
            where: {
              companyId: { in: companyIds },
              createdAt: { gte: since24h },
            },
            _count: { id: true },
          })
        : [];

      const statsByCompany = new Map<
        string,
        { sent24h: number; bounced24h: number; complained24h: number; failed24h: number }
      >();

      for (const row of recentLogs) {
        if (!row.companyId) continue;
        const curr = statsByCompany.get(row.companyId) || {
          sent24h: 0,
          bounced24h: 0,
          complained24h: 0,
          failed24h: 0,
        };
        const count = row._count.id;
        if (row.status === "SENT" || row.status === "DELIVERED") curr.sent24h += count;
        else if (row.status === "BOUNCED") curr.bounced24h += count;
        else if (row.status === "COMPLAINED") curr.complained24h += count;
        else if (row.status === "FAILED") curr.failed24h += count;
        statsByCompany.set(row.companyId, curr);
      }

      const tenants = companies.map((c) => {
        const st = statsByCompany.get(c.id) || {
          sent24h: 0,
          bounced24h: 0,
          complained24h: 0,
          failed24h: 0,
        };
        const total = st.sent24h + st.bounced24h + st.complained24h;
        const cfg = c.emailConfigurations[0] || null;
        return {
          companyId: c.id,
          name: c.name,
          slug: c.slug,
          contactEmail: c.contactEmail,
          customProvider: cfg
            ? {
                provider: cfg.provider,
                fromEmail: cfg.fromEmail,
                enabled: cfg.enabled,
                verified: cfg.verified,
                verificationStatus: cfg.verificationStatus,
              }
            : null,
          domainsCount: c._count.emailDomains,
          identitiesCount: c._count.emailIdentities,
          stats24h: {
            ...st,
            bounceRate: total > 0 ? Number(((st.bounced24h / total) * 100).toFixed(2)) : 0,
            complaintRate: total > 0 ? Number(((st.complained24h / total) * 100).toFixed(3)) : 0,
          },
          quota: c.emailTenantQuota || {
            planTier: "STANDARD",
            dailySendLimit: 500,
            monthlySendLimit: 10000,
            maxDomains: 3,
            maxIdentities: 10,
            marketingEnabled: true,
            sendingPaused: false,
            pauseReason: null,
          },
        };
      });

      return formatResponse(true, { tenants }, "Tenant email governance data fetched", 200);
    } catch (err: any) {
      console.error("[SuperAdmin Email Tenants API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch tenant email governance data", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const PATCH = withApiHandler(
  async (req: NextRequest) => {
    try {
      const parsed = await parseJsonBody(req, updateQuotaSchema);
      if (!parsed.success) return parsed.response;

      const { companyId, sendingPaused, pauseReason, ...rest } = parsed.data;

      const saved = await prisma.emailTenantQuota.upsert({
        where: { companyId },
        create: {
          companyId,
          ...rest,
          sendingPaused: Boolean(sendingPaused),
          pauseReason: sendingPaused ? pauseReason || "Paused by Super Admin" : null,
          pausedAt: sendingPaused ? new Date() : null,
        },
        update: {
          ...rest,
          ...(sendingPaused !== undefined
            ? {
                sendingPaused,
                pauseReason: sendingPaused ? pauseReason || "Paused by Super Admin" : null,
                pausedAt: sendingPaused ? new Date() : null,
              }
            : {}),
        },
      });

      return formatResponse(true, saved, "Tenant email quota & governance updated", 200);
    } catch (err: any) {
      console.error("[SuperAdmin Email Tenants API] PATCH error:", err);
      return formatResponse(false, null, "Failed to update tenant email governance", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
