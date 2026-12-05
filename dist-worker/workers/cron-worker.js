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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startCronLoop = startCronLoop;
exports.stopCronLoop = stopCronLoop;
require("./resolve-alias");
const lifecycle_1 = require("../lib/blog/lifecycle");
const bookingReminderNotifier_1 = require("../lib/services/bookingReminderNotifier");
const travelReminderNotifier_1 = require("../lib/travel/travelReminderNotifier");
const serviceRetentionNotifier_1 = require("../lib/automotive/serviceRetentionNotifier");
const weeklyDigestDeliveryService_1 = require("../lib/learning-engine/weeklyDigestDeliveryService");
const fitnessService_1 = require("../server/services/fitnessService");
const expirationWorker_1 = require("../lib/benefits/expirationWorker");
const paymentReconciliation_1 = require("../lib/events/paymentReconciliation");
const packageRenewalWorker_1 = require("../lib/packages/packageRenewalWorker");
const reminderWorker_1 = require("../lib/finance/reminderWorker");
const prismadb_1 = __importDefault(require("../server/db/prismadb"));
const redis_1 = __importStar(require("../lib/redis"));
const distributed_lock_1 = require("../lib/lock/distributed-lock");
const TICK_INTERVAL_MS = 60_000; // 1 minute lightweight wake-up check
const BLOG_PUBLISH_INTERVAL_MS = 5 * 60_000; // Every 5 minutes
const BENEFIT_EXPIRY_INTERVAL_MS = 5 * 60_000; // Every 5 minutes
const EVENT_PENDING_EXPIRY_INTERVAL_MS = 15 * 60_000; // Every 15 minutes
const BOOKING_REMINDER_INTERVAL_MS = 30 * 60_000; // Every 30 minutes
const TRAVEL_REMINDER_INTERVAL_MS = 30 * 60_000; // Every 30 minutes
const WEEKLY_DIGEST_INTERVAL_MS = 6 * 60 * 60_000; // Every 6 hours (ISO-week idempotent)
const FITNESS_EXPIRY_INTERVAL_MS = 6 * 60 * 60_000; // Every 6 hours (3-day per-member idempotent)
const AUTOMOTIVE_RETENTION_INTERVAL_MS = 24 * 60 * 60_000; // Daily 90-day service reminder sweep
const PACKAGE_RENEWAL_CRON_HOUR_UTC = Math.max(0, Math.min(23, parseInt(process.env.PACKAGE_RENEWAL_CRON_HOUR_UTC || "2", 10) || 2));
const BOOKING_REMINDER_HOURS_AHEAD = Math.max(1, Math.min(168, parseInt(process.env.BOOKING_REMINDER_HOURS_AHEAD || "24", 10) || 24));
let isRunning = true;
let lastBlogPublishAt = 0;
let lastBenefitExpiryAt = 0;
let lastEventPendingExpiryAt = 0;
let lastBookingReminderAt = 0;
let lastTravelReminderAt = 0;
let lastWeeklyDigestAt = 0;
let lastFitnessExpiryAt = 0;
let lastAutomotiveRetentionAt = 0;
let lastFinanceLegalReminderAt = 0;
let lastPackageRenewalDateKey = "";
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
    if (now - lastEventPendingExpiryAt >= EVENT_PENDING_EXPIRY_INTERVAL_MS) {
        lastEventPendingExpiryAt = now;
        await runWithLock("cron:event_pending_expiry", 240, "EventPendingExpiry", async () => {
            const res = await (0, paymentReconciliation_1.releaseExpiredPendingEventPurchases)({ maxAgeMinutes: 30 });
            if (res.expiredCount > 0 || res.releasedTickets > 0) {
                console.log(`[CronWorker] EventPendingExpiry: expiredOrders=${res.expiredCount}, releasedTickets=${res.releasedTickets}`);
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
    if (now - lastTravelReminderAt >= TRAVEL_REMINDER_INTERVAL_MS) {
        lastTravelReminderAt = now;
        await runWithLock("cron:travel_reminders", 1500, "TravelReminders", async () => {
            const report = await (0, travelReminderNotifier_1.scanAndSendTravelReminders)();
            if (report.balanceScanned > 0 ||
                report.balanceSent > 0 ||
                report.preDepartureScanned > 0 ||
                report.preDepartureSent > 0 ||
                report.failed > 0) {
                console.log(`[CronWorker] TravelReminders: balanceSent=${report.balanceSent}/${report.balanceScanned}, preDepartureSent=${report.preDepartureSent}/${report.preDepartureScanned}, skipped=${report.skippedAlreadySent}, failed=${report.failed}`);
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
            const renewRes = await (0, fitnessService_1.processAutoRenewMemberships)().catch(() => ({ checked: 0, billedCount: 0 }));
            const expRes = await (0, fitnessService_1.expirePastDueMemberships)().catch(() => ({ checked: 0, expiredCount: 0 }));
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
            if (totalChecked > 0 || totalSent > 0 || expRes.expiredCount > 0 || renewRes.billedCount > 0) {
                console.log(`[CronWorker] FitnessExpiryReminders: renewed=${renewRes.billedCount}, expired=${expRes.expiredCount}, tenants=${companies.length}, checked=${totalChecked}, sent=${totalSent}`);
            }
        });
    }
    if (!isRunning)
        return;
    if (now - lastAutomotiveRetentionAt >= AUTOMOTIVE_RETENTION_INTERVAL_MS) {
        lastAutomotiveRetentionAt = now;
        await runWithLock("cron:automotive_service_reminders", 300, "AutomotiveServiceReminders", async () => {
            const res = await (0, serviceRetentionNotifier_1.scanAndSendDueServiceReminders)(100);
            if (res.scanned > 0) {
                console.log(`[CronWorker] AutomotiveServiceReminders: scanned=${res.scanned}, sent=${res.sent}, completedWithoutPhone=${res.completedWithoutPhone}, failed=${res.failed}`);
            }
        });
    }
    if (!isRunning)
        return;
    if (now - lastFinanceLegalReminderAt >= FITNESS_EXPIRY_INTERVAL_MS) {
        lastFinanceLegalReminderAt = now;
        await runWithLock("cron:finance_legal_reminders", 300, "FinanceLegalReminders", async () => {
            const res = await (0, reminderWorker_1.runFinanceLegalReminderSweep)();
            if (res.contractsChecked > 0 || res.complianceChecked > 0) {
                console.log(`[CronWorker] FinanceLegalReminders: contracts=${res.contractsChecked}, compliance=${res.complianceChecked}, alerts=${res.alertsEmitted}`);
            }
        });
    }
    if (!isRunning)
        return;
    const nowDate = new Date(now);
    const todayUtcKey = nowDate.toISOString().slice(0, 10);
    if (nowDate.getUTCHours() >= PACKAGE_RENEWAL_CRON_HOUR_UTC &&
        lastPackageRenewalDateKey !== todayUtcKey) {
        lastPackageRenewalDateKey = todayUtcKey;
        const dailyDoneKey = `cron:package_renewals:done:${todayUtcKey}`;
        let alreadyDoneToday = false;
        if ((0, redis_1.isRedisAvailable)()) {
            try {
                alreadyDoneToday = Boolean(await redis_1.default.get(dailyDoneKey));
            }
            catch {
                // Proceed with distributed lock + DB-level idempotency if Redis read fails
            }
        }
        if (!alreadyDoneToday) {
            await runWithLock(`cron:package_renewals:${todayUtcKey}`, 1800, "PackageRenewals", async () => {
                const summary = await (0, packageRenewalWorker_1.processDuePackageRenewals)();
                if ((0, redis_1.isRedisAvailable)()) {
                    await redis_1.default.set(dailyDoneKey, new Date().toISOString(), "EX", 90_000).catch(() => { });
                }
                if (summary.expiredPackages > 0 ||
                    summary.renewalsProcessed > 0 ||
                    summary.expiryRemindersSent > 0 ||
                    summary.errors.length > 0) {
                    console.log(`[CronWorker] PackageRenewals (${todayUtcKey}): expired=${summary.expiredPackages}, dueSubs=${summary.dueSubscriptions}, renewed=${summary.renewalsProcessed}, skipped=${summary.skippedAlreadyProcessed}, reminders=${summary.expiryRemindersSent}, errors=${summary.errors.length}`);
                }
            });
        }
    }
}
async function startCronLoop() {
    isRunning = true;
    console.log("🚀 Starting SalesmanPro Lightweight Cron Worker...");
    console.log(`   Schedules: BlogPublish=5m | BenefitExpiry=5m | EventPendingExpiry=15m | BookingReminders=30m (${BOOKING_REMINDER_HOURS_AHEAD}h ahead) | TravelReminders=30m | WeeklyLearningDigest=6h | FitnessExpiryReminders=6h | AutomotiveServiceReminders=24h | PackageRenewals=daily@${String(PACKAGE_RENEWAL_CRON_HOUR_UTC).padStart(2, "0")}:00UTC`);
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
