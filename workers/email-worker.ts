/**
 * workers/email-worker.ts
 *
 * Standalone PM2 / Docker worker process for SalesmanPro's BullMQ email queues:
 * - `email-delivery`: Transactional & direct email dispatch
 * - `email-broadcast`: Bulk promotional & platform communication broadcasts
 */

import "./resolve-alias";
import {
  createEmailWorker,
  createEmailBroadcastWorker,
} from "@/lib/email/queue/emailWorker";
import { closeAllSmtpPools } from "@/lib/email/providers/SmtpProvider";

console.log("🚀 Starting SalesmanPro Email Delivery & Broadcast Worker...");

const deliveryWorker = createEmailWorker();
const broadcastWorker = createEmailBroadcastWorker();

console.log(
  "✅ SalesmanPro Email Worker running (listening on email-delivery & email-broadcast)."
);

process.on("unhandledRejection", (reason: any) => {
  console.error(
    "⚠️ [EMAIL_WORKER] Unhandled Rejection (non-fatal):",
    reason?.message || reason
  );
});

process.on("uncaughtException", (error: Error) => {
  console.error("🚨 [EMAIL_WORKER] Uncaught Exception:", error.message);
  setTimeout(() => process.exit(1), 5000);
});

const shutdown = async (signal: string) => {
  console.log(`\n🛑 Received ${signal}. Shutting down Email Worker gracefully...`);
  try {
    await Promise.all([deliveryWorker.close(), broadcastWorker.close()]);
    closeAllSmtpPools();
    console.log("✅ Email Worker and SMTP pools closed.");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error during email worker shutdown:", error);
    process.exit(1);
  }
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
