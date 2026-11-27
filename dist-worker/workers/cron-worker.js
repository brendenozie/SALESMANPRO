"use strict";
/**
 * workers/cron-worker.ts
 *
 * Lightweight Unified Cron Worker for self-hosted deployments.
 * Replaces Vercel Cron triggers for periodic tasks that do not already have
 * a dedicated BullMQ scheduler (database backups are handled by backup-worker).
 *
 * Tasks:
 * - Scheduled blog publication & expiration archival (every 5 minutes)
 * - Service booking 24h pre-appointment WhatsApp reminders (every 30 minutes)
 * - Weekly learning-impact digest notifications for principals, teachers & instructors (checked every 6 hours, idempotent per ISO week)
 *
 * Uses distributed Redis locks (`acquireLock` / `releaseLock`) so multi-server
 * deployments never execute duplicate runs, and sleeps between ticks to keep
 * CPU and memory overhead minimal.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startCronLoop = startCronLoop;
exports.stopCronLoop = stopCronLoop;
require("./resolve-alias");
const lifecycle_1 = require("../lib/blog/lifecycle");
const bookingReminderNotifier_1 = require("../lib/services/bookingReminderNotifier");
const weeklyDigestDeliveryService_1 = require("../lib/learning-engine/weeklyDigestDeliveryService");
const fitnessService_1 = require("../server/services/fitnessService");
const expirationWorker_1 = require("../lib/benefits/expirationWorker");
const prismadb_1 = __importDefault(require("../server/db/prismadb"));
const distributed_lock_1 = require("../lib/lock/distributed-lock");
const TICK_INTERVAL_MS = 60_000; // 1 minute lightweight wake-up check
const BLOG_PUBLISH_INTERVAL_MS = 5 * 60_000; // Every 5 minutes
const BENEFIT_EXPIRY_INTERVAL_MS = 5 * 60_000; // Every 5 minutes
const BOOKING_REMINDER_INTERVAL_MS = 30 * 60_000; // Every 30 minutes
const WEEKLY_DIGEST_INTERVAL_MS = 6 * 60 * 60_000; // Every 6 hours (ISO-week idempotent)
const FITNESS_EXPIRY_INTERVAL_MS = 6 * 60 * 60_000; // Every 6 hours (3-day per-member idempotent)
const BOOKING_REMINDER_HOURS_AHEAD = Math.max(1, Math.min(168, parseInt(process.env.BOOKING_REMINDER_HOURS_AHEAD || "24", 10) || 24));
let isRunning = true;
let lastBlogPublishAt = 0;
let lastBenefitExpiryAt = 0;
let lastBookingReminderAt = 0;
let lastWeeklyDigestAt = 0;
let lastFitnessExpiryAt = 0;
async function runWithLock(lockKey, leaseSeconds, label, fn) {
    const lock = await (0, distributed_lock_1.acquireLock)(lockKey, leaseSeconds);
    if (!lock) {
        return;
    }
    try {
        await fn();
    }
    catch (err) {
        console.error(`[CronWorker] ${label} failed:`, err?.message || err);
    }
    finally {
        await (0, distributed_lock_1.releaseLock)(lock).catch(() => { });
    }
}
async function runTick() {
    const now = Date.now();
    if (now - lastBlogPublishAt >= BLOG_PUBLISH_INTERVAL_MS) {
        lastBlogPublishAt = now;
        await runWithLock("cron:blog_publish", 240, "BlogPublish", async () => {
            const report = await (0, lifecycle_1.executeScheduledPublications)();
            if (report.publishedCount > 0 || report.expiredArchivedCount > 0 || report.errors.length > 0) {
                console.log(`[CronWorker] BlogPublish: published=${report.publishedCount}, archived=${report.expiredArchivedCount}, errors=${report.errors.length}`);
            }
        });
    }
    if (!isRunning)
        return;
    if (now - lastBenefitExpiryAt >= BENEFIT_EXPIRY_INTERVAL_MS) {
        lastBenefitExpiryAt = now;
        await runWithLock("cron:benefit_expiration_sweep", 240, "BenefitExpirationSweep", async () => {
            const report = await (0, expirationWorker_1.runBenefitExpirationSweep)();
            if (report.releasedReservations > 0 ||
                report.expiredProgrammes > 0 ||
                report.expiredCoupons > 0 ||
                report.expiredAwards > 0) {
                console.log(`[CronWorker] BenefitExpirationSweep: releasedReservations=${report.releasedReservations}, expiredProgrammes=${report.expiredProgrammes}, expiredCoupons=${report.expiredCoupons}, expiredAwards=${report.expiredAwards}`);
            }
        });
    }
    if (!isRunning)
        return;
    if (now - lastBookingReminderAt >= BOOKING_REMINDER_INTERVAL_MS) {
        lastBookingReminderAt = now;
        await runWithLock(`cron:booking_reminders:${BOOKING_REMINDER_HOURS_AHEAD}h`, 1500, "BookingReminders", async () => {
            const report = await (0, bookingReminderNotifier_1.scanAndSendUpcomingBookingReminders)(BOOKING_REMINDER_HOURS_AHEAD);
            if (report.scanned > 0 || report.sent > 0 || report.failed > 0) {
                console.log(`[CronWorker] BookingReminders (${BOOKING_REMINDER_HOURS_AHEAD}h): scanned=${report.scanned}, sent=${report.sent}, skipped=${report.skippedAlreadySent + report.skippedNoPhone}, failed=${report.failed}`);
            }
        });
    }
    if (!isRunning)
        return;
    if (now - lastWeeklyDigestAt >= WEEKLY_DIGEST_INTERVAL_MS) {
        lastWeeklyDigestAt = now;
        await runWithLock("cron:weekly_learning_impact_digest", 1800, "WeeklyLearningDigest", async () => {
            const res = await (0, weeklyDigestDeliveryService_1.deliverWeeklyLearningImpactDigests)();
            if (res.notificationsCreated > 0 || res.companiesProcessed > 0) {
                console.log(`[CronWorker] WeeklyLearningDigest (${res.weekKey}): companies=${res.companiesProcessed}, created=${res.notificationsCreated}, skipped=${res.skippedDuplicates}`);
            }
        });
    }
    if (!isRunning)
        return;
    if (now - lastFitnessExpiryAt >= FITNESS_EXPIRY_INTERVAL_MS) {
        lastFitnessExpiryAt = now;
        await runWithLock("cron:fitness_expiry_reminders", 1800, "FitnessExpiryReminders", async () => {
            const companies = await prismadb_1.default.fitnessMembership.findMany({
                where: { status: "ACTIVE" },
                select: { companyId: true },
                distinct: ["companyId"],
            });
            let totalChecked = 0;
            let totalSent = 0;
            for (const row of companies) {
                const res = await (0, fitnessService_1.dispatchExpiringMembershipReminders)(row.companyId, 7);
                totalChecked += res.checked;
                totalSent += res.sentCount;
            }
            if (totalChecked > 0 || totalSent > 0) {
                console.log(`[CronWorker] FitnessExpiryReminders: tenants=${companies.length}, checked=${totalChecked}, sent=${totalSent}`);
            }
        });
    }
}
async function startCronLoop() {
    isRunning = true;
    console.log("🚀 Starting SalesmanPro Lightweight Cron Worker...");
    console.log(`   Schedules: BlogPublish=5m | BookingReminders=30m (${BOOKING_REMINDER_HOURS_AHEAD}h ahead) | WeeklyLearningDigest=6h | FitnessExpiryReminders=6h`);
    await runTick();
    while (isRunning) {
        await new Promise((resolve) => setTimeout(resolve, TICK_INTERVAL_MS));
        if (!isRunning)
            break;
        await runTick();
    }
    console.log("✅ [CronWorker] Stopped gracefully.");
}
function stopCronLoop() {
    isRunning = false;
}
if (require.main === module) {
    process.on("unhandledRejection", (reason) => {
        console.error("⚠️ [CronWorker] Unhandled Rejection (non-fatal):", reason?.message || reason);
    });
    process.on("uncaughtException", (error) => {
        console.error("🚨 [CronWorker] Uncaught Exception:", error.message);
        setTimeout(() => process.exit(1), 5000);
    });
    const shutdown = (signal) => {
        console.log(`\n🛑 [CronWorker] Received ${signal}. Shutting down gracefully...`);
        stopCronLoop();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
    startCronLoop().catch((err) => {
        console.error("🚨 [CronWorker] Fatal startup error:", err);
        process.exit(1);
    });
}
