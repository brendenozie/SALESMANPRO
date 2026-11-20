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
    ] = await Promise.all([
      prisma.aIAgentTask.count({ where: companyWhere }),
      prisma.aIAgentTask.count({ where: { ...companyWhere, status: AgentTaskStatus.COMPLETED } }),
      prisma.aIAgentApproval.count({ where: { ...companyWhere, status: AgentApprovalStatus.PENDING } }),
      prisma.aIAgentTask.count({ where: { ...companyWhere, status: AgentTaskStatus.RUNNING } }),
      prisma.aIAgentTask.count({ where: { ...companyWhere, status: AgentTaskStatus.FAILED } }),
      prisma.aIAgent.count({ where: { ...companyWhere, enabled: true } }),
      prisma.aIAgentEscalation.count({ where: { ...companyWhere, status: { in: ["OPEN", "PENDING"] } } }).catch(() => 0),
      auth.companyId ? creditLedger.getBalance(auth.companyId).catch(() => 0) : 0,
    ]);

    // Aggregate credit usage across all workforce tasks
    const taskCreditsAggregate = await prisma.aIAgentTask.aggregate({
      where: companyWhere,
      _sum: {
        creditsUsed: true,
      },
    });

    const totalCreditsUsed = taskCreditsAggregate._sum.creditsUsed || 0;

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
        totalTasks,
        completedTasks,
        pendingApprovals,
        runningTasks,
        failedTasks,
        activeAgents,
        escalationCount,
        creditBalance,
        totalCreditsUsed,
        estimatedHoursSaved: Number(hoursSaved),
        successRatePercentage: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100,
        taskCompletionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100,
        resolutionRate: completedTasks > 0 ? Math.max(0, Math.round(((completedTasks - escalationCount) / completedTasks) * 100)) : 100,
        escalationRate: completedTasks > 0 ? Math.round((escalationCount / completedTasks) * 100) : 0,
        costPerCompletedTask: completedTasks > 0 ? (totalCreditsUsed / completedTasks).toFixed(2) : "0.00",
        toolExecutionAccuracy: totalTasks > 0 ? Math.round(((totalTasks - failedTasks) / totalTasks) * 100) : 100,
      },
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
