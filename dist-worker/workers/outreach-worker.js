"use strict";
/**
 * workers/outreach-worker.ts
 *
 * Standalone worker process for processing Outreach Campaigns and Deliveries via BullMQ.
 * Run with PM2 or Docker.
 */
Object.defineProperty(exports, "__esModule", { value: true });
require("./resolve-alias");
const outreachQueue_1 = require("@/lib/outreach/queue/outreachQueue");
console.log("🚀 Starting SalesmanPro Outreach & Communication Worker...");
const worker = (0, outreachQueue_1.createOutreachWorker)();
console.log("✅ Outreach Worker running and listening for campaign and message jobs.");
// Top-level unhandled exception / rejection guard
process.on("unhandledRejection", (reason) => {
    console.error("⚠️ [OUTREACH_WORKER] Unhandled Rejection (non-fatal):", reason?.message || reason);
});
process.on("uncaughtException", (error) => {
    console.error("🚨 [OUTREACH_WORKER] Uncaught Exception:", error.message);
    setTimeout(() => process.exit(1), 5000);
});
// Graceful shutdown handling
const shutdown = async (signal) => {
    console.log(`\n🛑 Received ${signal}. Shutting down Outreach Worker gracefully...`);
    try {
        await worker.close();
        console.log("✅ Outreach Worker closed.");
        process.exit(0);
    }
    catch (error) {
        console.error("❌ Error during worker shutdown:", error);
        process.exit(1);
    }
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
