import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const actor = resolveSupportActor(session);

    if (!actor) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }
    if (!actor.isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: "Forbidden: SUPER_ADMIN required" },
        { status: 403 }
      );
    }

    const searchParams = req.nextUrl.searchParams;
    const days = Math.min(365, Math.max(1, parseInt(searchParams.get("days") || "30", 10)));
    const environment = searchParams.get("environment") || undefined;
    const since = new Date(Date.now() - days * 86_400_000);

    const where: any = { createdAt: { gte: since } };
    if (environment && environment !== "ALL") {
      where.environment = environment;
    }

    const tickets = await prisma.supportTicket.findMany({
      where,
      take: 5000,
      select: {
        id: true,
        status: true,
        priority: true,
        severity: true,
        environment: true,
        channel: true,
        productModule: true,
        assignedToId: true,
        assignedToName: true,
        firstResponseAt: true,
        resolvedAt: true,
        slaBreachedAt: true,
        csatRating: true,
        createdAt: true,
      },
    });

    const byStatus: Record<string, number> = {};
    const byEnvironment: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    const byChannel: Record<string, number> = {};
    const byModule: Record<string, number> = {};
    const agentMap = new Map<string, { name: string; assigned: number; resolved: number }>();

    let unassigned = 0;
    let slaBreached = 0;
    let firstResponseTotalMs = 0;
    let firstResponseCount = 0;
    let resolutionTotalMs = 0;
    let resolutionCount = 0;
    let csatSum = 0;
    let csatCount = 0;

    for (const t of tickets) {
      byStatus[t.status] = (byStatus[t.status] || 0) + 1;
      byEnvironment[t.environment || "SALESMANPRO_PLATFORM"] =
        (byEnvironment[t.environment || "SALESMANPRO_PLATFORM"] || 0) + 1;
      byPriority[t.priority] = (byPriority[t.priority] || 0) + 1;
      byChannel[t.channel] = (byChannel[t.channel] || 0) + 1;
      if (t.productModule) {
        byModule[t.productModule] = (byModule[t.productModule] || 0) + 1;
      }

      if (!t.assignedToId) {
        unassigned++;
      } else {
        const key = t.assignedToId;
        const entry = agentMap.get(key) || {
          name: t.assignedToName || "Support Agent",
          assigned: 0,
          resolved: 0,
        };
        entry.assigned++;
        if (t.status === "RESOLVED" || t.status === "CLOSED") {
          entry.resolved++;
        }
        agentMap.set(key, entry);
      }

      if (t.slaBreachedAt) slaBreached++;

      if (t.firstResponseAt) {
        firstResponseTotalMs +=
          new Date(t.firstResponseAt).getTime() - new Date(t.createdAt).getTime();
        firstResponseCount++;
      }

      if (t.resolvedAt) {
        resolutionTotalMs +=
          new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime();
        resolutionCount++;
      }

      if (typeof t.csatRating === "number") {
        csatSum += t.csatRating;
        csatCount++;
      }
    }

    const total = tickets.length;
    const slaCompliancePct =
      total > 0 ? Math.round(((total - slaBreached) / total) * 1000) / 10 : 100;

    return NextResponse.json({
      success: true,
      days,
      analytics: {
        total,
        unassigned,
        slaBreached,
        slaCompliancePct,
        avgFirstResponseMinutes:
          firstResponseCount > 0
            ? Math.round(firstResponseTotalMs / firstResponseCount / 60_000)
            : null,
        avgResolutionHours:
          resolutionCount > 0
            ? Math.round((resolutionTotalMs / resolutionCount / 3600_000) * 10) / 10
            : null,
        avgCsat: csatCount > 0 ? Math.round((csatSum / csatCount) * 100) / 100 : null,
        csatCount,
        byStatus,
        byEnvironment,
        byPriority,
        byChannel,
        topModules: Object.entries(byModule)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([module, count]) => ({ module, count })),
        agents: Array.from(agentMap.values()).sort((a, b) => b.assigned - a.assigned),
      },
    });
  } catch (err: any) {
    console.error("GET /api/support/analytics error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load support analytics" },
      { status: 500 }
    );
  }
}
