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

import "./resolve-alias";
import {
  createEmailWorker,
  createEmailBroadcastWorker,
} from "@/lib/email/queue/emailWorker";
import { closeAllSmtpPools } from "@/lib/email/providers/SmtpProvider";
import { createNotificationWorker } from "@/lib/notifications/queue/notificationWorker";
import { createOutreachWorker } from "@/lib/outreach/queue/outreachQueue";
import { createAnalyticsWorker } from "@/lib/analytics/queue/analyticsWorker";
import { startCronLoop, stopCronLoop } from "./cron-worker";
import { startObservabilityLoop, stopObservabilityLoop } from "./observability-worker";
import { startDomainSslLoop, stopDomainSslLoop } from "./domain-ssl-worker";

console.log("🚀 Starting SalesmanPro Consolidated Core Workers...");

const activeBullWorkers: Array<{ name: string; worker: { close: () => Promise<void> } }> = [];

function startBullWorker(name: string, factory: () => any) {
  try {
    const w = factory();
    if (w && typeof w.close === "function") {
      activeBullWorkers.push({ name, worker: w });
      console.log(`  ✅ [${name}] listening`);
    } else {
      console.log(`  ℹ️ [${name}] skipped (not initialized)`);
    }
  } catch (err: any) {
    console.error(`  ⚠️ [${name}] failed to initialize:`, err?.message || err);
  }
}

startBullWorker("email-delivery", createEmailWorker);
startBullWorker("email-broadcast", createEmailBroadcastWorker);
startBullWorker("notification", createNotificationWorker);
startBullWorker("outreach", createOutreachWorker);
startBullWorker("analytics", createAnalyticsWorker);

startCronLoop().catch((err) => {
  console.error("⚠️ [CoreWorkers:Cron] Loop error:", err?.message || err);
});

startObservabilityLoop().catch((err) => {
  console.error("⚠️ [CoreWorkers:Observability] Loop error:", err?.message || err);
});

try {
  startDomainSslLoop();
} catch (err: any) {
  console.error("⚠️ [CoreWorkers:DomainSSL] Failed to start:", err?.message || err);
}

console.log("✅ SalesmanPro Consolidated Core Workers online.");

process.on("unhandledRejection", (reason: any) => {
  console.error("⚠️ [CORE_WORKERS] Unhandled Rejection (non-fatal):", reason?.message || reason);
});

process.on("uncaughtException", (error: Error) => {
  console.error("🚨 [CORE_WORKERS] Uncaught Exception:", error.message);
  setTimeout(() => process.exit(1), 5000);
});

let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n🛑 [CORE_WORKERS] Received ${signal}. Shutting down gracefully...`);
  try {
    stopCronLoop();
    stopObservabilityLoop();
    stopDomainSslLoop();
    await Promise.allSettled(activeBullWorkers.map((entry) => entry.worker.close()));
    closeAllSmtpPools();
    console.log("✅ [CORE_WORKERS] Shutdown complete.");
    process.exit(0);
  } catch (err) {
    console.error("❌ [CORE_WORKERS] Error during shutdown:", err);
    process.exit(1);
  }
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
