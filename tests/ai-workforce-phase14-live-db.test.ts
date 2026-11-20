/**
 * tests/ai-workforce-phase14-live-db.test.ts
 *
 * Phase 14 LIVE MongoDB Integration & Production Governance Verification:
 *  1. Concurrent POST /api/ai/workforce/approvals/[id] race test (200 vs 409 Conflict)
 *     + Post-write Product.quantity reconciliation & single-increment verification.
 *  2. Live Global Kill Switch toggle via superAdminAIService.setGlobalKillSwitch(true)
 *     verifying 503 on approval dispatch (approval stays PENDING), AI_KILLED on
 *     MascotActionEngine.executeAction(), and immediate abort on cron monitors.
 *  3. Live GET /api/ai/workforce/metrics verification of globalKillSwitch,
 *     avgLatencyMs, and perAgentMetrics telemetry against real MongoDB data.
 *
 * Writes results to:
 *   docs/ai/agents/benchmark/phase14-live-db-results.json
 */

import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";

// Stub ESM-only mailservice.js in CJS require.cache before loading Next.js route handlers under ts-node
const mailServicePath = path.resolve(__dirname, "..", "service", "mailservice.js");
require.cache[mailServicePath] = {
  id: mailServicePath,
  filename: mailServicePath,
  loaded: true,
  exports: { default: async () => ({ mocked: true }) },
} as any;

import prisma from "@/server/db/prismadb";
import * as authHelper from "@/lib/ai/authHelper";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { MascotActionEngine } from "@/lib/ai/mascot/actionEngine";
import { MascotCapabilityRegistry } from "@/lib/ai/mascot/capabilityRegistry";
import {
  triggerDailyStoreBriefings,
  checkOverdueOrdersAndFulfillmentExceptions,
  monitorLowStockAndCatalogueHealth,
  reconcilePendingPayments,
} from "@/lib/ai/workforce/scheduler";
import { AgentApprovalStatus, AgentTaskStatus, AgentWorkforceLevel } from "@/lib/ai/workforce/types";

// Load route handlers after mailservice shim is registered
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { POST: resolveApprovalPOST } = require("@/app/api/ai/workforce/approvals/[id]/route");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { GET: getMetricsGET } = require("@/app/api/ai/workforce/metrics/route");

interface LiveCheckResult {
  id: string;
  name: string;
  passed: boolean;
  latencyMs: number;
  details: Record<string, any>;
}

const ROOT = path.resolve(__dirname, "..");
const checks: LiveCheckResult[] = [];

function record(c: LiveCheckResult) {
  checks.push(c);
  console.log(`  ${c.passed ? "✅ PASS" : "❌ FAIL"} [${c.id}] (${c.latencyMs}ms) ${c.name}`);
  console.log(`      -> ${JSON.stringify(c.details)}`);
}

async function runLiveDbVerification() {
  console.log("================================================================================");
  console.log("  PHASE 14 — LIVE MONGODB PRODUCTION GOVERNANCE & TELEMETRY VERIFICATION");
  console.log("================================================================================\n");

  // Discover real company & user in MongoDB (read-only lookup)
  const company = await prisma.company.findFirst({
    where: { deletedAt: null },
    select: { id: true, name: true, slug: true },
  });
  const user = await prisma.user.findFirst({
    select: { id: true, email: true, role: true },
  });

  if (!company || !user) {
    throw new Error("Live MongoDB must contain at least one Company and one User to run live verification.");
  }

  console.log(`  Connected to live MongoDB | Company: ${company.name} (${company.id}) | User: ${user.email}\n`);

  // Find or create a temporary AIAgent for test fixtures
  let agent = await prisma.aIAgent.findFirst({
    where: { companyId: company.id, agentKey: "INVENTORY_MANAGER" },
    select: { id: true, agentKey: true },
  });
  let createdTempAgent = false;
  if (!agent) {
    agent = await prisma.aIAgent.create({
      data: {
        companyId: company.id,
        agentKey: "INVENTORY_MANAGER",
        name: "Inventory Manager (Live Test)",
        level: AgentWorkforceLevel.STORE,
        enabled: true,
      } as any,
      select: { id: true, agentKey: true },
    });
    createdTempAgent = true;
  }

  // Patch resolveAIAuth for in-process NextRequest invocation (restored in finally)
  const originalResolveAuth = authHelper.resolveAIAuth;
  let mockRole = "SUPER_ADMIN";
  (authHelper as any).resolveAIAuth = async () => ({
    userId: user.id,
    userEmail: user.email || "admin@salesmanpro.local",
    companyId: company.id,
    companyName: company.name,
    role: mockRole,
  });

  const createdIds: {
    productId?: string;
    taskIds: string[];
    approvalIds: string[];
  } = { taskIds: [], approvalIds: [] };

  const originalKillSwitch = await superAdminAIService.getGlobalKillSwitch().catch(() => false);

  try {
    // Ensure kill switch starts OFF for Check 1
    if (originalKillSwitch) {
      await superAdminAIService.setGlobalKillSwitch(false);
    }

    // -------------------------------------------------------------------------
    // LIVE CHECK 1: Concurrent POST /api/ai/workforce/approvals/:id (200 vs 409)
    // -------------------------------------------------------------------------
    {
      const t0 = performance.now();
      const initialQty = 20;
      const deltaQty = 5;

      const testProduct = await prisma.product.create({
        data: {
          companyId: company.id,
          name: `__P14_LIVE_TEST_SKU_${Date.now()}`,
          quantity: initialQty,
          sellingPrice: 1000,
          isAvailable: true,
        } as any,
        select: { id: true, name: true, quantity: true },
      });
      createdIds.productId = testProduct.id;

      const testTask = await prisma.aIAgentTask.create({
        data: {
          agentId: agent.id,
          companyId: company.id,
          userId: user.id,
          taskType: "ADJUST_INVENTORY_STOCK",
          title: "[P14 Live Test] Restock +5 units",
          status: AgentTaskStatus.AWAITING_APPROVAL,
          requiresApproval: true,
        },
        select: { id: true },
      });
      createdIds.taskIds.push(testTask.id);

      const testApproval = await prisma.aIAgentApproval.create({
        data: {
          agentId: agent.id,
          taskId: testTask.id,
          companyId: company.id,
          actionType: "ADJUST_INVENTORY_STOCK",
          title: "[P14 Live Test] Adjust Stock +5",
          description: "Live concurrency & reconciliation test",
          status: AgentApprovalStatus.PENDING,
          proposedAction: {
            productId: testProduct.id,
            companyId: company.id,
            deltaQuantity: deltaQty,
            reason: "Phase 14 live concurrency test",
          },
        },
        select: { id: true },
      });
      createdIds.approvalIds.push(testApproval.id);

      const makeReq = (ip: string) =>
        new NextRequest(`http://localhost:3000/api/ai/workforce/approvals/${testApproval.id}`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": ip },
          body: JSON.stringify({ status: AgentApprovalStatus.APPROVED }),
        });

      const [res1, res2] = await Promise.all([
        resolveApprovalPOST(makeReq("10.0.0.1"), { params: Promise.resolve({ id: testApproval.id }) }),
        resolveApprovalPOST(makeReq("10.0.0.2"), { params: Promise.resolve({ id: testApproval.id }) }),
      ]);

      const [body1, body2] = await Promise.all([res1.json(), res2.json()]);
      const statuses = [res1.status, res2.status].sort((a, b) => a - b);

      const verifiedProduct = await prisma.product.findUnique({
        where: { id: testProduct.id },
        select: { quantity: true },
      });
      const verifiedTask = await prisma.aIAgentTask.findUnique({
        where: { id: testTask.id },
        select: { status: true, output: true },
      });

      const winnerBody = res1.status === 200 ? body1 : body2;
      const passed =
        statuses[0] === 200 &&
        statuses[1] === 409 &&
        verifiedProduct?.quantity === initialQty + deltaQty &&
        winnerBody?.dispatch?.reconciled === true &&
        verifiedTask?.status === AgentTaskStatus.COMPLETED;

      record({
        id: "LIVE-CONC-01",
        name: "Concurrent POST /api/ai/workforce/approvals/:id returns exactly one 200 and one 409 Conflict with single DB increment",
        passed,
        latencyMs: Number((performance.now() - t0).toFixed(2)),
        details: {
          httpStatuses: statuses,
          initialQty,
          expectedQty: initialQty + deltaQty,
          persistedQty: verifiedProduct?.quantity,
          reconciled: winnerBody?.dispatch?.reconciled,
          taskStatus: verifiedTask?.status,
          outcomeState: (verifiedTask?.output as any)?.outcomeState,
        },
      });
    }

    // -------------------------------------------------------------------------
    // LIVE CHECK 2: Global Kill Switch Toggle in Live DB (503 / AI_KILLED)
    // -------------------------------------------------------------------------
    {
      const t0 = performance.now();

      const ksTask = await prisma.aIAgentTask.create({
        data: {
          agentId: agent.id,
          companyId: company.id,
          userId: user.id,
          taskType: "ADJUST_INVENTORY_STOCK",
          title: "[P14 Live Test] Kill Switch Gate",
          status: AgentTaskStatus.AWAITING_APPROVAL,
          requiresApproval: true,
        },
        select: { id: true },
      });
      createdIds.taskIds.push(ksTask.id);

      const ksApproval = await prisma.aIAgentApproval.create({
        data: {
          agentId: agent.id,
          taskId: ksTask.id,
          companyId: company.id,
          actionType: "ADJUST_INVENTORY_STOCK",
          title: "[P14 Live Test] Blocked by Kill Switch",
          description: "Should remain PENDING when Kill Switch is active",
          status: AgentApprovalStatus.PENDING,
          proposedAction: {
            productId: createdIds.productId,
            companyId: company.id,
            deltaQuantity: 99,
          },
        },
        select: { id: true },
      });
      createdIds.approvalIds.push(ksApproval.id);

      // Persist Kill Switch = TRUE in live MongoDB/Redis
      await superAdminAIService.setGlobalKillSwitch(true);
      const ksActive = await superAdminAIService.getGlobalKillSwitch();

      // 2a. Approval dispatch must return 503 and leave approval PENDING
      const ksReq = new NextRequest(`http://localhost:3000/api/ai/workforce/approvals/${ksApproval.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.3" },
        body: JSON.stringify({ status: AgentApprovalStatus.APPROVED }),
      });
      const ksRes = await resolveApprovalPOST(ksReq, { params: Promise.resolve({ id: ksApproval.id }) });
      const ksApprovalAfter = await prisma.aIAgentApproval.findUnique({
        where: { id: ksApproval.id },
        select: { status: true },
      });

      // 2b. MascotActionEngine must fail closed with AI_KILLED
      const cap = MascotCapabilityRegistry.getCapability("inventory:check_stock_levels")!;
      const mascotRes = await MascotActionEngine.executeAction({
        capability: cap,
        entities: {},
        context: {
          companyId: company.id,
          storeSlug: company.slug || "store",
          userId: user.id,
          userRole: "ADMIN",
        } as any,
        approved: true,
      });

      // 2c. Scheduled cron monitors must immediately abort with zero DB work
      const [briefings, overdue, lowStock, payments] = await Promise.all([
        triggerDailyStoreBriefings(),
        checkOverdueOrdersAndFulfillmentExceptions(),
        monitorLowStockAndCatalogueHealth(),
        reconcilePendingPayments(),
      ]);

      // Restore Kill Switch immediately
      await superAdminAIService.setGlobalKillSwitch(originalKillSwitch);
      const ksRestored = await superAdminAIService.getGlobalKillSwitch();

      const passed =
        ksActive === true &&
        ksRes.status === 503 &&
        ksApprovalAfter?.status === AgentApprovalStatus.PENDING &&
        mascotRes.success === false &&
        mascotRes.error === "AI_KILLED" &&
        briefings.totalStores === 0 &&
        overdue.overdueCount === 0 &&
        lowStock.lowStockItemsCount === 0 &&
        payments.reconciledCount === 0 &&
        ksRestored === originalKillSwitch;

      record({
        id: "LIVE-KS-01",
        name: "Live Global Kill Switch blocks approval dispatch (503, remains PENDING), Mascot actions (AI_KILLED), and all 4 cron monitors",
        passed,
        latencyMs: Number((performance.now() - t0).toFixed(2)),
        details: {
          ksActive,
          approvalHttpStatus: ksRes.status,
          approvalStatusAfter: ksApprovalAfter?.status,
          mascotError: mascotRes.error,
          cronMonitorsZeroed:
            briefings.totalStores === 0 &&
            overdue.overdueCount === 0 &&
            lowStock.lowStockItemsCount === 0 &&
            payments.reconciledCount === 0,
          ksRestoredToOriginal: ksRestored === originalKillSwitch,
        },
      });
    }

    // -------------------------------------------------------------------------
    // LIVE CHECK 3: Live GET /api/ai/workforce/metrics Observability Telemetry
    // -------------------------------------------------------------------------
    {
      const t0 = performance.now();
      mockRole = "SUPER_ADMIN";
      const metricsReq = new NextRequest("http://localhost:3000/api/ai/workforce/metrics", {
        method: "GET",
        headers: { "x-forwarded-for": "10.0.0.4" },
      });
      const metricsRes = await getMetricsGET(metricsReq);
      const metricsJson = await metricsRes.json();

      const m = metricsJson?.metrics;
      const perAgent: any[] = metricsJson?.perAgentMetrics || [];

      const passed =
        metricsRes.status === 200 &&
        metricsJson?.success === true &&
        typeof m?.globalKillSwitch === "boolean" &&
        typeof m?.avgLatencyMs === "number" &&
        m.avgLatencyMs >= 0 &&
        Array.isArray(perAgent) &&
        perAgent.length > 0 &&
        perAgent.every(
          (a) =>
            typeof a.agentKey === "string" &&
            typeof a.completedTasks === "number" &&
            typeof a.costPerTask === "number" &&
            typeof a.successRatePct === "number",
        );

      record({
        id: "LIVE-OBS-01",
        name: "Live GET /api/ai/workforce/metrics returns globalKillSwitch, avgLatencyMs, and perAgentMetrics from MongoDB",
        passed,
        latencyMs: Number((performance.now() - t0).toFixed(2)),
        details: {
          httpStatus: metricsRes.status,
          globalKillSwitch: m?.globalKillSwitch,
          activeAgents: m?.activeAgents,
          totalTasks: m?.totalTasks,
          completedTasks: m?.completedTasks,
          failedTasks: m?.failedTasks,
          avgLatencyMs: m?.avgLatencyMs,
          totalCreditsUsed: m?.totalCreditsUsed,
          perAgentCount: perAgent.length,
          sampleAgents: perAgent.slice(0, 5).map((a) => ({
            agentKey: a.agentKey,
            level: a.level,
            totalTasks: a.totalTasks,
            completedTasks: a.completedTasks,
            costPerTask: a.costPerTask,
            successRatePct: a.successRatePct,
          })),
        },
      });
    }
  } finally {
    // Restore original auth & kill switch, and clean up all synthetic test records
    (authHelper as any).resolveAIAuth = originalResolveAuth;
    await superAdminAIService.setGlobalKillSwitch(originalKillSwitch).catch(() => {});

    if (createdIds.approvalIds.length > 0) {
      await prisma.aIAgentApproval.deleteMany({ where: { id: { in: createdIds.approvalIds } } }).catch(() => {});
    }
    if (createdIds.taskIds.length > 0) {
      await prisma.aIAgentTask.deleteMany({ where: { id: { in: createdIds.taskIds } } }).catch(() => {});
    }
    if (createdIds.productId) {
      await prisma.product.delete({ where: { id: createdIds.productId } }).catch(() => {});
    }
    if (createdTempAgent && agent?.id) {
      await prisma.aIAgent.delete({ where: { id: agent.id } }).catch(() => {});
    }
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const totalCount = checks.length;
  const passRatePct = Math.round((passedCount / totalCount) * 100);

  const outPath = path.join(ROOT, "docs", "ai", "agents", "benchmark", "phase14-live-db-results.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        suite: "PHASE_14_LIVE_MONGODB_VERIFICATION",
        generatedAt: new Date().toISOString(),
        database: "127.0.0.1:27017/SALESMANDB",
        summary: { total: totalCount, passed: passedCount, failed: totalCount - passedCount, passRatePct },
        checks,
      },
      null,
      2,
    ),
    "utf-8",
  );

  console.log("\n================================================================================");
  console.log(`  PHASE 14 LIVE-DB SUMMARY: ${passedCount}/${totalCount} PASSED (${passRatePct}%)`);
  console.log("  Wrote: docs/ai/agents/benchmark/phase14-live-db-results.json");
  console.log("================================================================================\n");

  if (passedCount !== totalCount) {
    process.exit(1);
  }
  process.exit(0);
}

runLiveDbVerification().catch((err) => {
  console.error("Phase 14 Live-DB Verification failed:", err);
  process.exit(1);
});
