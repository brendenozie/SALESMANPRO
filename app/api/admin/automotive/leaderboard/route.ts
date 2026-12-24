import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/**
 * GET /api/admin/automotive/leaderboard
 * Returns per-agent test-drive-to-sale conversion rates, closed deal volume, and commission totals.
 */
export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    const companyId = context.companyId!;

    const [agents, showings, offers, commissions] = await Promise.all([
      prisma.salesAgent
        .findMany({
          where: { companyId },
          select: {
            id: true,
            userId: true,
            isActive: true,
            user: { select: { name: true, email: true } },
          },
          take: 100,
        })
        .catch(() => []),
      prisma.showing
        .findMany({
          where: { companyId },
          select: { agentId: true, agentName: true, status: true },
          take: 500,
        })
        .catch(() => []),
      prisma.offerContract
        .findMany({
          where: { companyId },
          select: { agentId: true, agentName: true, status: true, offerAmount: true },
          take: 500,
        })
        .catch(() => []),
      prisma.commission
        .findMany({
          where: { companyId, status: { in: ["PENDING", "COMPLETED"] } },
          select: { salesAgentId: true, commissionEarned: true },
          take: 500,
        })
        .catch(() => []),
    ]);

    type AgentRow = {
      id: string;
      name: string;
      testDrives: number;
      completedTestDrives: number;
      closedDeals: number;
      dealVolume: number;
      commissionTotal: number;
      conversionRate: number;
    };

    const map = new Map<string, AgentRow>();
    const ensure = (id: string, name: string): AgentRow => {
      const key = id || name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: id || key,
          name: name || "Sales Agent",
          testDrives: 0,
          completedTestDrives: 0,
          closedDeals: 0,
          dealVolume: 0,
          commissionTotal: 0,
          conversionRate: 0,
        });
      }
      return map.get(key)!;
    };

    for (const a of agents) {
      ensure(a.userId || a.id, a.user?.name || a.user?.email || "Sales Agent");
    }

    for (const s of showings) {
      const key = s.agentId || (s.agentName || "").toLowerCase();
      if (!key) continue;
      const row = ensure(s.agentId || key, s.agentName || "Agent");
      row.testDrives += 1;
      if (s.status === "Completed") row.completedTestDrives += 1;
    }

    for (const o of offers) {
      const key = o.agentId || (o.agentName || "").toLowerCase();
      if (!key) continue;
      const row = ensure(o.agentId || key, o.agentName || "Agent");
      // An accepted offer is a reservation. Only a completed one is a sale.
      if (o.status === "Closed") {
        row.closedDeals += 1;
        row.dealVolume += Number(o.offerAmount || 0);
      }
    }

    // Commissions name the agent record; the rows are kept by the person's account.
    const accountOf = new Map(agents.map((a) => [a.id, a.userId || a.id]));
    for (const c of commissions) {
      const row = map.get(accountOf.get(c.salesAgentId) || c.salesAgentId);
      if (row) {
        row.commissionTotal += Number(c.commissionEarned || 0);
      }
    }

    const leaderboard = Array.from(map.values())
      .map((r) => ({
        ...r,
        conversionRate:
          r.testDrives > 0 ? Number(((r.closedDeals / r.testDrives) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.closedDeals - a.closedDeals || b.dealVolume - a.dealVolume || b.testDrives - a.testDrives);

    return NextResponse.json({
      success: true,
      data: { results: leaderboard },
    });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.view", "reports.sales"] },
);
