/**
 * lib/ai/agents/agentRunner.ts
 *
 * Safe Multi-Tenant AI Agent Runner for SalesmanPro.
 * Unified with WorkforceOrchestrator: Bounded domain tools, real database queries,
 * partitioned tenant memory, and authoritative credit ledger deductions.
 */

import { AIExecutionContext } from "../types";
import { WorkforceOrchestrator } from "../workforce/orchestrator";
import { AgentWorkforceLevel, AnyAgentKey } from "../workforce/types";

export interface AgentRunInput {
  prompt: string;
  agentRole?: "SALES_ASSISTANT" | "SUPPORT_REP" | "MARKETING_ADVISOR" | "BUSINESS_ANALYST" | string;
  conversationHistory?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  modelId?: string;
  maxSteps?: number;
}

export class AgentRunner {
  private orchestrator: WorkforceOrchestrator;

  constructor() {
    this.orchestrator = new WorkforceOrchestrator();
  }

  public async run(input: AgentRunInput, context: AIExecutionContext) {
    // Map role to canonical StoreAgentKey
    const roleMap: Record<string, AnyAgentKey> = {
      SALES_ASSISTANT: "SALES_AGENT",
      SALES_AGENT: "SALES_AGENT",
      SUPPORT_REP: "SUPPORT_AGENT",
      SUPPORT_AGENT: "SUPPORT_AGENT",
      MARKETING_ADVISOR: "MARKETING_MANAGER",
      MARKETING_MANAGER: "MARKETING_MANAGER",
      BUSINESS_ANALYST: "BUSINESS_ANALYST",
      INVENTORY_CONTROLLER: "INVENTORY_MANAGER",
      STORE_MANAGER: "STORE_MANAGER",
      RESTAURANT_CONCIERGE: "RESTAURANT_AGENT",
      SCHOOL_CONCIERGE: "SCHOOL_AGENT",
      CLINIC_CONCIERGE: "CLINIC_AGENT",
      PROPERTY_SPECIALIST: "REAL_ESTATE_AGENT",
      FULFILMENT_SPECIALIST: "ORDER_FULFILMENT_AGENT",
    };

    const targetKey: AnyAgentKey = roleMap[input.agentRole || "SALES_ASSISTANT"] || "SALES_AGENT";

    const traceId = `tr_agent_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const executionResult = await this.orchestrator.execute(
      {
        agentKey: targetKey,
        prompt: input.prompt,
        conversationHistory: input.conversationHistory,
        modelId: input.modelId,
        maxSteps: input.maxSteps || 4,
      },
      {
        companyId: context.companyId,
        userId: context.userId,
        level: AgentWorkforceLevel.STORE,
        source: context.source || "AGENT",
        channel: "WEB",
        traceId,
        estimatedCredits: 2.0,
      }
    );

    return {
      reply: executionResult.reply,
      status: executionResult.status,
      toolCalls: executionResult.toolCallsExecuted,
      creditsConsumed: executionResult.creditsConsumed,
      latencyMs: executionResult.latencyMs,
      taskId: executionResult.taskId,
      approvalId: executionResult.approvalId,
      escalationId: executionResult.escalationId,
    };
  }
}

export const agentRunner = new AgentRunner();
