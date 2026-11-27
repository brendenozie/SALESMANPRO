"use strict";
/**
 * workers/core-workers.ts
 *
 * Consolidated lightweight worker host running all 7 low-footprint background
 * services inside a single Node.js runtime (sharing one Prisma connection pool
 * and V8 heap instead of 7 separate processes):
 *   1. Email Delivery & Broadcast (BullMQ)
 *   2. Unified Notifications (BullMQ)
 *   3. Outreach & Campaigns (BullMQ)
 *   4. Analytics Aggregation (BullMQ)
 *   5. Lightweight Cron Schedules (interval loop)
 *   6. Observability & Health Telemetry (interval loop)
 *   7. Domain SSL Provisioning & Renewal (interval loop)
 *
 * Heavy/isolated workers (video-transcode, backup, whatsapp, ai-workforce,
 * ai-job, mascot-task) remain in their own dedicated PM2 processes.
 */
Object.defineProperty(exports, "__esModule", { value: true });
require("./resolve-alias");
const emailWorker_1 = require("@/lib/email/queue/emailWorker");
const SmtpProvider_1 = require("@/lib/email/providers/SmtpProvider");
const notificationWorker_1 = require("@/lib/notifications/queue/notificationWorker");
const outreachQueue_1 = require("@/lib/outreach/queue/outreachQueue");
const analyticsWorker_1 = require("@/lib/analytics/queue/analyticsWorker");
const cron_worker_1 = require("./cron-worker");
const observability_worker_1 = require("./observability-worker");
const domain_ssl_worker_1 = require("./domain-ssl-worker");
console.log("🚀 Starting SalesmanPro Consolidated Core Workers...");
const activeBullWorkers = [];
function startBullWorker(name, factory) {
    try {
        const w = factory();
        if (w && typeof w.close === "function") {
            activeBullWorkers.push({ name, worker: w });
            console.log(`  ✅ [${name}] listening`);
        }
        else {
            console.log(`  ℹ️ [${name}] skipped (not initialized)`);
        }
    }
    catch (err) {
        console.error(`  ⚠️ [${name}] failed to initialize:`, err?.message || err);
    }
}
startBullWorker("email-delivery", emailWorker_1.createEmailWorker);
startBullWorker("email-broadcast", emailWorker_1.createEmailBroadcastWorker);
startBullWorker("notification", notificationWorker_1.createNotificationWorker);
startBullWorker("outreach", outreachQueue_1.createOutreachWorker);
startBullWorker("analytics", analyticsWorker_1.createAnalyticsWorker);
(0, cron_worker_1.startCronLoop)().catch((err) => {
    console.error("⚠️ [CoreWorkers:Cron] Loop error:", err?.message || err);
});
(0, observability_worker_1.startObservabilityLoop)().catch((err) => {
    console.error("⚠️ [CoreWorkers:Observability] Loop error:", err?.message || err);
});
try {
    (0, domain_ssl_worker_1.startDomainSslLoop)();
}
catch (err) {
    console.error("⚠️ [CoreWorkers:DomainSSL] Failed to start:", err?.message || err);
}
console.log("✅ SalesmanPro Consolidated Core Workers online.");
process.on("unhandledRejection", (reason) => {
    console.error("⚠️ [CORE_WORKERS] Unhandled Rejection (non-fatal):", reason?.message || reason);
});
process.on("uncaughtException", (error) => {
    console.error("🚨 [CORE_WORKERS] Uncaught Exception:", error.message);
    setTimeout(() => process.exit(1), 5000);
});
let shuttingDown = false;
const shutdown = async (signal) => {
    if (shuttingDown)
        return;
    shuttingDown = true;
    console.log(`\n🛑 [CORE_WORKERS] Received ${signal}. Shutting down gracefully...`);
    try {
        (0, cron_worker_1.stopCronLoop)();
        (0, observability_worker_1.stopObservabilityLoop)();
        (0, domain_ssl_worker_1.stopDomainSslLoop)();
        await Promise.allSettled(activeBullWorkers.map((entry) => entry.worker.close()));
        (0, SmtpProvider_1.closeAllSmtpPools)();
        console.log("✅ [CORE_WORKERS] Shutdown complete.");
        process.exit(0);
    }
    catch (err) {
        console.error("❌ [CORE_WORKERS] Error during shutdown:", err);
        process.exit(1);
    }
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
