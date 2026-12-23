/**
 * app/api/admin/email/analytics/route.ts
 *
 * Honest, verifiable tenant email analytics.
 * Explicitly separates provider acceptance (SENT), webhook-confirmed delivery (DELIVERED),
 * bounces, complaints, failed, queued, inbox unread/open/resolved counts,
 * average first-response time, and domain/provider health.
 */

import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const url = new URL(req.url);
      const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get("days") || "30", 10) || 30));
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const [
        deliveryGroups,
        unreadThreads,
        openThreads,
        resolvedThreads,
        domains,
        accounts,
        providerConfig,
        respondedThreads,
      ] = await Promise.all([
        prisma.emailDeliveryLog.groupBy({
          by: ["status"],
          where: { companyId, createdAt: { gte: since } },
          _count: { id: true },
        }),
        prisma.emailThread.count({ where: { companyId, isUnread: true, folder: "INBOX" } }),
        prisma.emailThread.count({ where: { companyId, status: "OPEN", folder: { not: "TRASH" } } }),
        prisma.emailThread.count({ where: { companyId, status: { in: ["RESOLVED", "CLOSED"] } } }),
        prisma.emailDomain.findMany({
          where: { companyId },
          select: { domain: true, status: true, spfStatus: true, dkimStatus: true, dmarcStatus: true },
        }),
        prisma.emailAccount.findMany({
          where: { companyId },
          select: { email: true, provider: true, syncStatus: true, lastSyncedAt: true },
        }),
        prisma.emailConfiguration.findFirst({
          where: { companyId, scope: "STORE" },
          select: { provider: true, verified: true, verificationStatus: true, enabled: true },
        }),
        prisma.emailThread.findMany({
          where: { companyId, firstResponseAt: { not: null }, createdAt: { gte: since } },
          select: { createdAt: true, firstResponseAt: true },
          take: 200,
        }),
      ]);

      const counts: Record<string, number> = {
        QUEUED: 0,
        PROCESSING: 0,
        SENT: 0,
        DELIVERED: 0,
        DEFERRED: 0,
        BOUNCED: 0,
        COMPLAINED: 0,
        FAILED: 0,
      };
      for (const g of deliveryGroups) {
        counts[g.status] = g._count.id;
      }

      const totalAccepted = counts.SENT + counts.DELIVERED + counts.BOUNCED + counts.COMPLAINED;
      const bounceRatePct =
        totalAccepted > 0 ? Number(((counts.BOUNCED / totalAccepted) * 100).toFixed(2)) : 0;

      let avgFirstResponseMinutes: number | null = null;
      if (respondedThreads.length > 0) {
        const totalMs = respondedThreads.reduce((acc, t) => {
          const diff = (t.firstResponseAt?.getTime() || t.createdAt.getTime()) - t.createdAt.getTime();
          return acc + Math.max(0, diff);
        }, 0);
        avgFirstResponseMinutes = Math.round(totalMs / respondedThreads.length / 60000);
      }

      return formatResponse(
        true,
        {
          windowDays: days,
          delivery: {
            providerAccepted: counts.SENT,
            confirmedDelivered: counts.DELIVERED,
            bounced: counts.BOUNCED,
            complained: counts.COMPLAINED,
            failed: counts.FAILED,
            queued: counts.QUEUED + counts.PROCESSING + counts.DEFERRED,
            bounceRatePct,
          },
          inbox: {
            unreadThreads,
            openThreads,
            resolvedThreads,
            avgFirstResponseMinutes,
          },
          health: {
            domains,
            accounts,
            gateway: providerConfig || { provider: "PLATFORM_FALLBACK", verified: true, verificationStatus: "FALLBACK" },
          },
        },
        "Email analytics fetched",
        200
      );
    } catch (err: any) {
      console.error("[EmailAnalytics API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email analytics", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
