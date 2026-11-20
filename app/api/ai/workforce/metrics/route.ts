import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/workforce/metrics/route.ts
 *
 * Operational Telemetry & ROI Metrics for AI Workforce.
 * Returns:
 * - Active agent counts & health
 * - Tasks executed (completed, running, waiting approval, failed)
 * - Credits consumed & estimated time saved
 * - Escalations and pending human approvals
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { creditLedger } from "@/lib/ai/creditLedger";
import { AgentTaskStatus, AgentApprovalStatus } from "@/lib/ai/workforce/types";
import { superAdminAIService } from "@/lib/ai/superAdminService";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const isSuperAdmin = auth.role === "SUPER_ADMIN";

    const companyWhere = isSuperAdmin ? {} : { companyId: auth.companyId };

    const [
      totalTasks,
      completedTasks,
      pendingApprovals,
      runningTasks,
      failedTasks,
      activeAgents,
      escalationCount,
      creditBalance,
      globalKillSwitch,
      executionLatencyAgg,
      agentsList,
      agentTaskRollup,
    ] = await Promise.all([
      prisma.aIAgentTask.count({ where: companyWhere }),
      prisma.aIAgentTask.count({ where: { ...companyWhere, status: AgentTaskStatus.COMPLETED } }),
      prisma.aIAgentApproval.count({ where: { ...companyWhere, status: AgentApprovalStatus.PENDING } }),
      prisma.aIAgentTask.count({ where: { ...companyWhere, status: AgentTaskStatus.RUNNING } }),
      prisma.aIAgentTask.count({ where: { ...companyWhere, status: AgentTaskStatus.FAILED } }),
      prisma.aIAgent.count({ where: { ...companyWhere, enabled: true } }),
      prisma.aIAgentEscalation.count({ where: { ...companyWhere, status: { in: ["OPEN", "PENDING"] } } }).catch(() => 0),
      auth.companyId ? creditLedger.getBalance(auth.companyId).catch(() => 0) : 0,
      superAdminAIService.getGlobalKillSwitch().catch(() => false),
      prisma.aIAgentExecution
        .aggregate({
          where: isSuperAdmin ? {} : { task: { companyId: auth.companyId } },
          _avg: { latencyMs: true },
        })
        .catch(() => ({ _avg: { latencyMs: 0 } })),
      prisma.aIAgent
        .findMany({
          where: companyWhere,
          select: { id: true, agentKey: true, name: true, level: true, enabled: true },
          take: 50,
        })
        .catch(() => []),
      prisma.aIAgentTask
        .findMany({
          where: companyWhere,
          select: { agentId: true, status: true, creditsUsed: true },
          orderBy: { createdAt: "desc" },
          take: 500,
        })
        .catch(() => []),
    ]);

    // Aggregate credit usage across all workforce tasks
    const taskCreditsAggregate = await prisma.aIAgentTask.aggregate({
      where: companyWhere,
      _sum: {
        creditsUsed: true,
      },
    });

    const totalCreditsUsed = taskCreditsAggregate._sum.creditsUsed || 0;
    const avgLatencyMs = Math.round(executionLatencyAgg?._avg?.latencyMs || 0);

    // Per-agent operational telemetry & cost intelligence
    const perAgentMap = new Map<
      string,
      {
        agentKey: string;
        name: string;
        level: string;
        enabled: boolean;
        totalTasks: number;
        completedTasks: number;
        failedTasks: number;
        runningTasks: number;
        creditsUsed: number;
      }
    >();
    for (const ag of agentsList) {
      perAgentMap.set(ag.id, {
        agentKey: ag.agentKey,
        name: ag.name,
        level: ag.level,
        enabled: ag.enabled,
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        runningTasks: 0,
        creditsUsed: 0,
      });
    }
    for (const t of agentTaskRollup) {
      const entry = perAgentMap.get(t.agentId);
      if (!entry) continue;
      entry.totalTasks += 1;
      entry.creditsUsed += Number(t.creditsUsed || 0);
      if (t.status === AgentTaskStatus.COMPLETED) entry.completedTasks += 1;
      else if (t.status === AgentTaskStatus.FAILED) entry.failedTasks += 1;
      else if (t.status === AgentTaskStatus.RUNNING) entry.runningTasks += 1;
    }
    const perAgentMetrics = Array.from(perAgentMap.values()).map((a) => ({
      ...a,
      creditsUsed: Number(a.creditsUsed.toFixed(2)),
      costPerTask: a.completedTasks > 0 ? Number((a.creditsUsed / a.completedTasks).toFixed(2)) : 0,
      successRatePct: a.totalTasks > 0 ? Math.round((a.completedTasks / a.totalTasks) * 100) : 100,
    }));

    // ROI estimation:
    // Average operational task handled by an AI agent saves ~8 minutes of human staff labor
    const estimatedMinutesSaved = completedTasks * 8;
    const hoursSaved = (estimatedMinutesSaved / 60).toFixed(1);

    // Recent task activity stream (last 5)
    const recentTasks = await prisma.aIAgentTask.findMany({
      where: companyWhere,
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        agent: {
          select: {
            agentKey: true,
            name: true,
            level: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      metrics: {
        globalKillSwitch,
        totalTasks,
        completedTasks,
        pendingApprovals,
        runningTasks,
        failedTasks,
        activeAgents,
        escalationCount,
        creditBalance,
        totalCreditsUsed,
        avgLatencyMs,
        estimatedHoursSaved: Number(hoursSaved),
        successRatePercentage: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100,
        taskCompletionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100,
        resolutionRate: completedTasks > 0 ? Math.max(0, Math.round(((completedTasks - escalationCount) / completedTasks) * 100)) : 100,
        escalationRate: completedTasks > 0 ? Math.round((escalationCount / completedTasks) * 100) : 0,
        costPerCompletedTask: completedTasks > 0 ? (totalCreditsUsed / completedTasks).toFixed(2) : "0.00",
        toolExecutionAccuracy: totalTasks > 0 ? Math.round(((totalTasks - failedTasks) / totalTasks) * 100) : 100,
      },
      perAgentMetrics,
      recentTasks,
    });
  } catch (error: any) {
    console.error("[WORKFORCE_METRICS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve workforce metrics" },
      { status: error.statusCode || 500 },
    );
  }
}
