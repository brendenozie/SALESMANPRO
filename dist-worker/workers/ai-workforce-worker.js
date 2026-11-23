"use strict";
/**
 * workers/ai-workforce-worker.ts
 *
 * Standalone BullMQ Worker for the 3-Tier SalesmanPro AI Agent Workforce.
 * Executes asynchronous, long-running agent tasks, multi-step growth campaigns,
 * and Ghuba marketplace intelligence processing.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createWorkforceWorker = createWorkforceWorker;
require("./resolve-alias");
const bullmq_1 = require("bullmq");
const redis_1 = require("@/lib/redis");
const queue_1 = require("@/lib/ai/workforce/queue");
const orchestrator_1 = require("@/lib/ai/workforce/orchestrator");
const scheduler_1 = require("@/lib/ai/workforce/scheduler");
const taskWatchdog_1 = require("@/lib/ai/lifecycle/taskWatchdog");
const superAdminService_1 = require("@/lib/ai/superAdminService");
console.log("🚀 Starting SalesmanPro AI Workforce Background Worker...");
const orchestrator = new orchestrator_1.WorkforceOrchestrator();
function createWorkforceWorker() {
    const worker = new bullmq_1.Worker(queue_1.WORKFORCE_QUEUE_NAME, async (job) => {
        // 0. Global Kill Switch Enforcement (Phase 14 Emergency Governance)
        const isGlobalKilled = await superAdminService_1.superAdminAIService.getGlobalKillSwitch().catch(() => false);
        if (isGlobalKilled) {
            console.warn(`[WORKFORCE_WORKER] Global AI Kill Switch is ACTIVE. Skipping job ${job.id} (${job.name}).`);
            return { aborted: true, reason: "AI_KILLED" };
        }
        // 1. Handle Scheduled Daily Store Briefing (07:00 EAT)
        if (job.name === "daily-store-briefing-cron") {
            console.log(`[WORKFORCE_CRON_JOB] Executing 07:00 EAT Daily Store Briefings...`);
            return await (0, scheduler_1.triggerDailyStoreBriefings)();
        }
        // 2. Handle Overdue Orders & Fulfillment Exceptions (~5 min)
        if (job.name === "overdue-orders-monitor-cron") {
            console.log(`[WORKFORCE_CRON_JOB] Executing Overdue Orders & Fulfillment Exception Monitor...`);
            return await (0, scheduler_1.checkOverdueOrdersAndFulfillmentExceptions)();
        }
        // 3. Handle Low Stock & Catalog Health Monitor (~15 min)
        if (job.name === "low-stock-monitor-cron") {
            console.log(`[WORKFORCE_CRON_JOB] Executing Low Stock & Catalog Health Monitor...`);
            return await (0, scheduler_1.monitorLowStockAndCatalogueHealth)();
        }
        // 4. Handle Payment Reconciliation (~10 min)
        if (job.name === "payment-reconciliation-cron") {
            console.log(`[WORKFORCE_CRON_JOB] Executing Payment Reconciliation Monitor...`);
            return await (0, scheduler_1.reconcilePendingPayments)();
        }
        const { input, context, existingTaskId, taskId } = job.data;
        const resolvedExistingTaskId = existingTaskId || taskId || context.taskId;
        console.log(`[WORKFORCE_JOB_START] Job ${job.id} - Agent: ${input.agentKey} - Level: ${context.level}`);
        try {
            const result = await orchestrator.execute(input, context, resolvedExistingTaskId);
            console.log(`[WORKFORCE_JOB_COMPLETE] Job ${job.id} - Status: ${result.status} - Cost: ${result.creditsUsed} credits`);
            return result;
        }
        catch (error) {
            console.error(`[WORKFORCE_JOB_ERROR] Job ${job.id} failed:`, error?.message || error);
            throw error;
        }
    }, {
        connection: redis_1.bullmqRedisConnection,
        concurrency: 3,
    });
    worker.on("error", (err) => {
        console.error("[WORKFORCE_WORKER_REDIS_ERROR] BullMQ worker connection error:", err.message);
    });
    worker.on("failed", (job, err) => {
        console.error(`[WORKFORCE_JOB_FAILED] Job ${job?.id} failed with error:`, err.message);
    });
    return worker;
}
const worker = createWorkforceWorker();
// Register scheduled cron triggers (e.g., 07:00 EAT Daily Store Briefings)
(0, scheduler_1.registerWorkforceSchedulers)().catch((err) => {
    console.error("❌ [WORKFORCE_WORKER] Failed to register workforce schedulers:", err);
});
// Start the continuous Agent Task Lifecycle Watchdog monitor (runs every 5 mins)
taskWatchdog_1.AgentTaskWatchdog.startWatchdogTimer();
console.log("✅ SalesmanPro AI Workforce Worker running and listening for agent jobs.");
// Top-level unhandled exception / rejection guard to prevent PM2 flapping
process.on("unhandledRejection", (reason) => {
    console.error("⚠️ [WORKFORCE_WORKER] Unhandled Rejection (non-fatal):", reason?.message || reason);
});
process.on("uncaughtException", (error) => {
    console.error("🚨 [WORKFORCE_WORKER] Uncaught Exception:", error.message);
    // Allow pending jobs to drain or exit gracefully without instantaneous crash
    setTimeout(() => process.exit(1), 5000);
});
// Graceful shutdown
const shutdown = async (signal) => {
    console.log(`\n🛑 Received ${signal}. Shutting down AI Workforce Worker gracefully...`);
    try {
        taskWatchdog_1.AgentTaskWatchdog.stopWatchdogTimer();
        await worker.close();
        console.log("✅ AI Workforce Worker closed.");
        process.exit(0);
    }
    catch (error) {
        console.error("❌ Error during workforce worker shutdown:", error);
        process.exit(1);
    }
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
