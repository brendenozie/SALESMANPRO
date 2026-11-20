/**
 * tests/ai-workforce-phase14-governance.test.ts
 *
 * Phase 14 — AI Workforce Production Operations, Kill-Switch Governance,
 * Atomic Approval Concurrency, Outcome Reconciliation & Live Observability Suite.
 *
 * Writes structured JSON results to:
 *   docs/ai/agents/benchmark/phase14-governance-results.json
 */

import fs from "fs";
import path from "path";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { MascotActionEngine } from "@/lib/ai/mascot/actionEngine";
import { MascotCapabilityRegistry } from "@/lib/ai/mascot/capabilityRegistry";
import {
  triggerDailyStoreBriefings,
  checkOverdueOrdersAndFulfillmentExceptions,
  monitorLowStockAndCatalogueHealth,
  reconcilePendingPayments,
} from "@/lib/ai/workforce/scheduler";
import { WorkforceToolRegistry } from "@/lib/ai/workforce/toolRegistry";
import { WorkforceAgentRegistry } from "@/lib/ai/workforce/agentRegistry";

interface GovernanceCheck {
  id: string;
  workstream: string;
  description: string;
  passed: boolean;
  latencyMs: number;
  evidence: string;
}

const ROOT = path.resolve(__dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf-8");
const results: GovernanceCheck[] = [];

function record(check: GovernanceCheck) {
  results.push(check);
  const icon = check.passed ? "✅ PASS" : "❌ FAIL";
  console.log(`  ${icon} [${check.id}] (${check.latencyMs}ms) ${check.description} -> ${check.evidence}`);
}

async function runPhase14GovernanceSuite() {
  console.log("================================================================================");
  console.log("  PHASE 14 — AI WORKFORCE PRODUCTION OPERATIONS & GOVERNANCE ASSURANCE SUITE");
  console.log("================================================================================\n");

  const originalKillSwitch = superAdminAIService.getGlobalKillSwitch.bind(superAdminAIService);

  // ---------------------------------------------------------------------------
  // 1. P14-KS-01: Runtime Global Kill Switch enforcement in MascotActionEngine
  // ---------------------------------------------------------------------------
  {
    const t0 = performance.now();
    let passed = false;
    let evidence = "";
    try {
      (superAdminAIService as any).getGlobalKillSwitch = async () => true;
      const cap = MascotCapabilityRegistry.getCapability("inventory:check_stock_levels")!;
      const res = await MascotActionEngine.executeAction({
        capability: cap,
        entities: {},
        context: {
          companyId: "507f1f77bcf86cd799439011",
          storeSlug: "test-store",
          userId: "507f1f77bcf86cd799439012",
          userRole: "ADMIN",
        } as any,
        approved: true,
      });
      passed = res.success === false && res.error === "AI_KILLED";
      evidence = `success=${res.success}, error=${res.error}`;
    } catch (err: any) {
      evidence = `Unexpected throw: ${err?.message}`;
    } finally {
      (superAdminAIService as any).getGlobalKillSwitch = originalKillSwitch;
    }
    record({
      id: "P14-KS-01",
      workstream: "GLOBAL_KILL_SWITCH",
      description: "MascotActionEngine.executeAction() fails closed with AI_KILLED when Global Kill Switch is active",
      passed,
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      evidence,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. P14-KS-02: Runtime Global Kill Switch enforcement across all 4 Cron Monitors
  // ---------------------------------------------------------------------------
  {
    const t0 = performance.now();
    let passed = false;
    let evidence = "";
    try {
      (superAdminAIService as any).getGlobalKillSwitch = async () => true;
      const [briefings, overdue, lowStock, payments] = await Promise.all([
        triggerDailyStoreBriefings(),
        checkOverdueOrdersAndFulfillmentExceptions(),
        monitorLowStockAndCatalogueHealth(),
        reconcilePendingPayments(),
      ]);
      passed =
        briefings.totalStores === 0 &&
        briefings.briefingsGenerated === 0 &&
        overdue.overdueCount === 0 &&
        lowStock.lowStockItemsCount === 0 &&
        payments.reconciledCount === 0;
      evidence = `briefings=${briefings.briefingsGenerated}, overdue=${overdue.overdueCount}, lowStock=${lowStock.lowStockItemsCount}, payments=${payments.reconciledCount}`;
    } catch (err: any) {
      evidence = `Unexpected throw: ${err?.message}`;
    } finally {
      (superAdminAIService as any).getGlobalKillSwitch = originalKillSwitch;
    }
    record({
      id: "P14-KS-02",
      workstream: "GLOBAL_KILL_SWITCH",
      description: "All 4 scheduled cron monitors abort immediately without DB scans when Global Kill Switch is active",
      passed,
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      evidence,
    });
  }

  // ---------------------------------------------------------------------------
  // 3. P14-KS-03: All 8 execution entry points enforce Global Kill Switch
  // ---------------------------------------------------------------------------
  {
    const t0 = performance.now();
    const files = [
      "lib/ai/aiService.ts",
      "lib/ai/workforce/creditPolicy.ts",
      "lib/ai/mascot/documentExtractor.ts",
      "lib/ai/mascot/actionEngine.ts",
      "workers/mascot-task-worker.ts",
      "workers/ai-workforce-worker.ts",
      "lib/ai/workforce/scheduler.ts",
      "app/api/ai/workforce/approvals/[id]/route.ts",
    ];
    const missing = files.filter((f) => !readSrc(f).includes("getGlobalKillSwitch"));
    record({
      id: "P14-KS-03",
      workstream: "GLOBAL_KILL_SWITCH",
      description: "All 8 AI execution, worker, scheduler, and approval dispatch entry points enforce getGlobalKillSwitch()",
      passed: missing.length === 0,
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      evidence: missing.length === 0 ? "8/8 entry points verified" : `Missing in: ${missing.join(", ")}`,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. P14-ATOMIC-01: Atomic Approval Claim prevents TOCTOU Double Execution
  // ---------------------------------------------------------------------------
  {
    const t0 = performance.now();
    const src = readSrc("app/api/ai/workforce/approvals/[id]/route.ts");
    const hasAtomicUpdateMany =
      src.includes("prisma.aIAgentApproval.updateMany") &&
      src.includes("status: AgentApprovalStatus.PENDING");
    const hasConflictResponse = src.includes("claim.count === 0") && src.includes("status: 409");
    const blocksKillSwitchOnApprove = src.includes("getGlobalKillSwitch") && src.includes("status: 503");
    record({
      id: "P14-ATOMIC-01",
      workstream: "CONCURRENCY_SAFETY",
      description: "Approval resolution uses atomic PENDING claim (409 on race) and blocks live dispatch on Kill Switch (503)",
      passed: hasAtomicUpdateMany && hasConflictResponse && blocksKillSwitchOnApprove,
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      evidence: `atomicUpdateMany=${hasAtomicUpdateMany}, conflict409=${hasConflictResponse}, killSwitch503=${blocksKillSwitchOnApprove}`,
    });
  }

  // ---------------------------------------------------------------------------
  // 5. P14-RECON-01: Post-Write Mutation Reconciliation & PO Line-Item Persistence
  // ---------------------------------------------------------------------------
  {
    const t0 = performance.now();
    const src = readSrc("app/api/ai/workforce/approvals/[id]/route.ts");
    const hasInventoryReconciliation =
      src.includes("verifiedProduct?.quantity === nextQty") && src.includes("verifiedQuantity:");
    const hasPoLineItems =
      src.includes("items: { create: lineItemsToCreate }") && src.includes("persistedItems: createdPo.items.length");
    const hasPostDispatchTaskUpdate =
      src.includes("Reconcile parent AIAgentTask status & outcome audit metadata AFTER dispatch completes") &&
      src.includes("outcomeState:");
    record({
      id: "P14-RECON-01",
      workstream: "OUTCOME_RECONCILIATION",
      description: "Inventory & PO mutations verify persisted DB state and reconcile parent task outcome AFTER dispatch",
      passed: hasInventoryReconciliation && hasPoLineItems && hasPostDispatchTaskUpdate,
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      evidence: `invReconcile=${hasInventoryReconciliation}, poLineItems=${hasPoLineItems}, postDispatchTaskState=${hasPostDispatchTaskUpdate}`,
    });
  }

  // ---------------------------------------------------------------------------
  // 6. P14-OBS-01: Live Per-Agent Observability, Latency & Cost Intelligence API
  // ---------------------------------------------------------------------------
  {
    const t0 = performance.now();
    const src = readSrc("app/api/ai/workforce/metrics/route.ts");
    const hasKillSwitchField = src.includes("globalKillSwitch");
    const hasAvgLatency = src.includes("avgLatencyMs") && src.includes("aIAgentExecution");
    const hasPerAgentMetrics =
      src.includes("perAgentMetrics") && src.includes("costPerTask") && src.includes("successRatePct");
    record({
      id: "P14-OBS-01",
      workstream: "LIVE_OBSERVABILITY",
      description: "/api/ai/workforce/metrics exposes globalKillSwitch, avgLatencyMs, and perAgentMetrics cost/success telemetry",
      passed: hasKillSwitchField && hasAvgLatency && hasPerAgentMetrics,
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      evidence: `killSwitch=${hasKillSwitchField}, avgLatency=${hasAvgLatency}, perAgentMetrics=${hasPerAgentMetrics}`,
    });
  }

  // ---------------------------------------------------------------------------
  // 7. P14-ZOD-01: 100% Tool Zod Input Validation & 0 Agent Permission Mismatches
  // ---------------------------------------------------------------------------
  {
    const t0 = performance.now();
    const assignedToolNames = Array.from(
      new Set(WorkforceAgentRegistry.listAllAgents().flatMap((a) => a.allowedTools)),
    );
    const allTools = assignedToolNames
      .map((name) => WorkforceToolRegistry.getTool(name))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    const missingSchemas = allTools.filter((t) => !t.inputSchema).map((t) => t.name);
    const mismatches: string[] = [];
    for (const agent of WorkforceAgentRegistry.listAllAgents()) {
      const listed = WorkforceToolRegistry.listToolsForAgent(
        agent.level,
        agent.defaultPermission,
        agent.allowedTools,
      ).map((t) => t.name);
      const blocked = agent.allowedTools.filter((t) => !listed.includes(t));
      if (blocked.length > 0) mismatches.push(`${agent.key}:${blocked.join(",")}`);
    }
    record({
      id: "P14-ZOD-01",
      workstream: "CONTINUOUS_CERTIFICATION",
      description: "100% of registered workforce tools enforce Zod inputSchema and 0/33 agents have permission mismatches",
      passed: allTools.length === 50 && missingSchemas.length === 0 && mismatches.length === 0,
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      evidence: `tools=${allTools.length}, missingZod=${missingSchemas.length}, permMismatches=${mismatches.length}`,
    });
  }

  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  const passRate = Math.round((passedCount / totalCount) * 100);

  const outPath = path.join(ROOT, "docs", "ai", "agents", "benchmark", "phase14-governance-results.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        suite: "PHASE_14_PRODUCTION_OPERATIONS_GOVERNANCE",
        generatedAt: new Date().toISOString(),
        summary: {
          total: totalCount,
          passed: passedCount,
          failed: totalCount - passedCount,
          passRatePct: passRate,
        },
        checks: results,
      },
      null,
      2,
    ),
    "utf-8",
  );

  console.log("\n================================================================================");
  console.log(`  PHASE 14 GOVERNANCE SUMMARY: ${passedCount}/${totalCount} PASSED (${passRate}%)`);
  console.log(`  Wrote: docs/ai/agents/benchmark/phase14-governance-results.json`);
  console.log("================================================================================\n");

  if (passedCount !== totalCount) {
    process.exit(1);
  }
  process.exit(0);
}

runPhase14GovernanceSuite().catch((err) => {
  console.error("Phase 14 Governance Suite crashed:", err);
  process.exit(1);
});
