"use strict";
/**
 * workers/email-worker.ts
 *
 * Standalone PM2 / Docker worker process for SalesmanPro's BullMQ email queues:
 * - `email-delivery`: Transactional & direct email dispatch
 * - `email-broadcast`: Bulk promotional & platform communication broadcasts
 */
Object.defineProperty(exports, "__esModule", { value: true });
require("./resolve-alias");
const emailWorker_1 = require("@/lib/email/queue/emailWorker");
const SmtpProvider_1 = require("@/lib/email/providers/SmtpProvider");
console.log("🚀 Starting SalesmanPro Email Delivery & Broadcast Worker...");
const deliveryWorker = (0, emailWorker_1.createEmailWorker)();
const broadcastWorker = (0, emailWorker_1.createEmailBroadcastWorker)();
console.log("✅ SalesmanPro Email Worker running (listening on email-delivery & email-broadcast).");
process.on("unhandledRejection", (reason) => {
    console.error("⚠️ [EMAIL_WORKER] Unhandled Rejection (non-fatal):", reason?.message || reason);
});
process.on("uncaughtException", (error) => {
    console.error("🚨 [EMAIL_WORKER] Uncaught Exception:", error.message);
    setTimeout(() => process.exit(1), 5000);
});
const shutdown = async (signal) => {
    console.log(`\n🛑 Received ${signal}. Shutting down Email Worker gracefully...`);
    try {
        await Promise.all([deliveryWorker.close(), broadcastWorker.close()]);
        (0, SmtpProvider_1.closeAllSmtpPools)();
        console.log("✅ Email Worker and SMTP pools closed.");
        process.exit(0);
    }
    catch (error) {
        console.error("❌ Error during email worker shutdown:", error);
        process.exit(1);
    }
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
