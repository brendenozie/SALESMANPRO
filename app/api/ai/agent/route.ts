import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/agent/route.ts
 *
 * POST /api/ai/agent
 * Executes multi-tenant AI agents (Sales Assistant, Support Specialist, Marketing Advisor, Business Analyst)
 * using bounded domain tools and authoritative credit ledger deductions.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { agentRunner } from "@/lib/ai/agents/agentRunner";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function POST(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const {
      prompt,
      agentRole = "SALES_ASSISTANT",
      conversationHistory,
      modelId,
      idempotencyKey,
    } = body;

    if (!prompt) {
      return NextResponse.json({ success: false, error: "Prompt is required" }, { status: 400 });
    }

    const result = await agentRunner.run(
      {
        prompt,
        agentRole,
        conversationHistory,
        modelId,
      },
      {
        companyId: auth.companyId,
        userId: auth.userId,
        source: "WEB",
        feature: `agent_${agentRole.toLowerCase()}`,
        idempotencyKey,
      },
    );

    return NextResponse.json({
      success: true,
      data: result,
      reply: result.reply,
      status: result.status,
      toolCalls: result.toolCalls,
      taskId: result.taskId,
      creditsConsumed: result.creditsConsumed,
    });
  } catch (error: any) {
    console.error("[POST_AI_AGENT_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Agent execution failed",
        code: error.code || "AGENT_EXECUTION_FAILED",
      },
      { status: error.statusCode || 500 },
    );
  }
}
