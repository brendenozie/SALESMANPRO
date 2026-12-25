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

import "./resolve-alias";
import { executeScheduledPublications } from "../lib/blog/lifecycle";
import {
  scanAndSendUpcomingBookingReminders,
  scanAndSendOverdueRebookingNudges,
} from "../lib/services/bookingReminderNotifier";
import { expireUnpaidHolds } from "../lib/services/serviceLifecycle";
import { retryCustomerUpdates } from "../lib/services/bookingNotifier";
import { retryAppointmentUpdates, sendAppointmentReminders, sendFollowUpReminders } from "../lib/healthcare/appointmentNotifier";
import { retryOrderUpdates } from "../lib/restaurant/orderNotifier";
import { retryShipmentUpdates } from "../lib/logistics/shipmentNotifier";
import { expireTravelHolds } from "../lib/travel/bookings";
import { retryTravelUpdates } from "../lib/travel/travelNotifications";
import { scanAndSendTravelReminders } from "../lib/travel/travelReminderNotifier";
import { scanAndSendDueServiceReminders } from "../lib/automotive/serviceRetentionNotifier";
import { deliverWeeklyLearningImpactDigests } from "../lib/learning-engine/weeklyDigestDeliveryService";
import {
  dispatchExpiringMembershipReminders, expirePastDueMemberships, processAutoRenewMemberships, releaseUnpaidClassHolds, remindUpcomingSessions,
} from "../server/services/fitnessService";
import { retryFitnessUpdates } from "../lib/fitness/notifications";
import { runBenefitExpirationSweep } from "../lib/benefits/expirationWorker";
import { releaseExpiredPendingEventPurchases } from "../lib/events/paymentReconciliation";
import { queueEventReminders, retryTicketUpdates } from "../lib/events/ticketNotifier";
import { processDuePackageRenewals } from "../lib/packages/packageRenewalWorker";
import { runFinanceLegalReminderSweep } from "../lib/finance/reminderWorker";
import { runPropertyRentAutomationSweep } from "../lib/properties/rentAutomationWorker";
import { sendViewingReminders } from "../lib/properties/viewingReminders";
import { runLmsInactivityNudgeJob } from "../lib/lms/inactivityNudgeService";
import prisma from "../server/db/prismadb";
import redisConnection, { isRedisAvailable } from "../lib/redis";
import { acquireLock, releaseLock } from "../lib/lock/distributed-lock";

const TICK_INTERVAL_MS = 60_000; // 1 minute lightweight wake-up check
const BLOG_PUBLISH_INTERVAL_MS = 5 * 60_000; // Every 5 minutes
const BENEFIT_EXPIRY_INTERVAL_MS = 5 * 60_000; // Every 5 minutes
const EVENT_PENDING_EXPIRY_INTERVAL_MS = 15 * 60_000; // Every 15 minutes
const BOOKING_REMINDER_INTERVAL_MS = 30 * 60_000; // Every 30 minutes
const BOOKING_UPKEEP_INTERVAL_MS = 2 * 60_000; // Unpaid holds and unsent customer updates
const TRAVEL_REMINDER_INTERVAL_MS = 30 * 60_000; // Every 30 minutes
const VIEWING_REMINDER_INTERVAL_MS = 30 * 60_000; // Property viewings in the next day
const WEEKLY_DIGEST_INTERVAL_MS = 6 * 60 * 60_000; // Every 6 hours (ISO-week idempotent)
const FITNESS_EXPIRY_INTERVAL_MS = 6 * 60 * 60_000; // Every 6 hours (3-day per-member idempotent)
const AUTOMOTIVE_RETENTION_INTERVAL_MS = 24 * 60 * 60_000; // Daily 90-day service reminder sweep
const SALON_REBOOK_NUDGE_INTERVAL_MS = 24 * 60 * 60_000; // Daily 28-45d salon/spa overdue rebooking sweep
const LMS_INACTIVITY_NUDGE_INTERVAL_MS = 24 * 60 * 60_000; // Daily 7d/14d learner inactivity nudge sweep
const PACKAGE_RENEWAL_CRON_HOUR_UTC = Math.max(
  0,
  Math.min(23, parseInt(process.env.PACKAGE_RENEWAL_CRON_HOUR_UTC || "2", 10) || 2)
);

const BOOKING_REMINDER_HOURS_AHEAD = Math.max(
  1,
  Math.min(168, parseInt(process.env.BOOKING_REMINDER_HOURS_AHEAD || "24", 10) || 24)
);

let isRunning = true;
let lastBlogPublishAt = 0;
let lastBenefitExpiryAt = 0;
let lastEventPendingExpiryAt = 0;
let lastBookingReminderAt = 0;
let lastBookingUpkeepAt = 0;
let lastTravelReminderAt = 0;
let lastViewingReminderAt = 0;
let lastWeeklyDigestAt = 0;
let lastFitnessExpiryAt = 0;
let lastAutomotiveRetentionAt = 0;
let lastSalonRebookNudgeAt = 0;
let lastFinanceLegalReminderAt = 0;
let lastPropertyRentAutomationAt = 0;
let lastLmsInactivityNudgeAt = 0;
let lastPackageRenewalDateKey = "";

async function runWithLock(
  lockKey: string,
  leaseSeconds: number,
  label: string,
  fn: () => Promise<void>
): Promise<void> {
  const lock = await acquireLock(lockKey, leaseSeconds);
  if (!lock) {
    return;
  }

  try {
    await fn();
  } catch (err: any) {
    console.error(`[CronWorker] ${label} failed:`, err?.message || err);
  } finally {
    await releaseLock(lock).catch(() => { });
  }
}

async function runTick(): Promise<void> {
  const now = Date.now();

  if (now - lastBlogPublishAt >= BLOG_PUBLISH_INTERVAL_MS) {
    lastBlogPublishAt = now;
    await runWithLock("cron:blog_publish", 240, "BlogPublish", async () => {
      const report = await executeScheduledPublications();
      if (report.publishedCount > 0 || report.expiredArchivedCount > 0 || report.errors.length > 0) {
        console.log(
          `[CronWorker] BlogPublish: published=${report.publishedCount}, archived=${report.expiredArchivedCount}, errors=${report.errors.length}`
        );
      }
    });
  }

  if (!isRunning) return;

  if (now - lastBenefitExpiryAt >= BENEFIT_EXPIRY_INTERVAL_MS) {
    lastBenefitExpiryAt = now;
    await runWithLock("cron:benefit_expiration_sweep", 240, "BenefitExpirationSweep", async () => {
      const report = await runBenefitExpirationSweep();
      if (
        report.releasedReservations > 0 ||
        report.expiredProgrammes > 0 ||
        report.expiredCoupons > 0 ||
        report.expiredAwards > 0
      ) {
        console.log(
          `[CronWorker] BenefitExpirationSweep: releasedReservations=${report.releasedReservations}, expiredProgrammes=${report.expiredProgrammes}, expiredCoupons=${report.expiredCoupons}, expiredAwards=${report.expiredAwards}`
        );
      }
    });
  }

  if (!isRunning) return;

  if (now - lastEventPendingExpiryAt >= EVENT_PENDING_EXPIRY_INTERVAL_MS) {
    lastEventPendingExpiryAt = now;
    await runWithLock("cron:event_pending_expiry", 240, "EventPendingExpiry", async () => {
      const res = await releaseExpiredPendingEventPurchases({ maxAgeMinutes: 30 });
      if (res.expiredCount > 0 || res.releasedTickets > 0) {
        console.log(
          `[CronWorker] EventPendingExpiry: expiredOrders=${res.expiredCount}, releasedTickets=${res.releasedTickets}`
        );
      }
      const reminders = await queueEventReminders();
      const updates = await retryTicketUpdates();
      if (reminders.queued > 0 || updates.scanned > 0) {
        console.log(
          `[CronWorker] EventMessages: reminders=${reminders.queued}, due=${updates.scanned}, sent=${updates.sent}, failed=${updates.failed}`
        );
      }
    });
  }

  if (!isRunning) return;

  if (now - lastBookingUpkeepAt >= BOOKING_UPKEEP_INTERVAL_MS) {
    lastBookingUpkeepAt = now;
    await runWithLock("cron:booking_upkeep", 240, "BookingUpkeep", async () => {
      const { expired } = await expireUnpaidHolds();
      const updates = await retryCustomerUpdates();
      await retryOrderUpdates();
      const shipments = await retryShipmentUpdates();
      if (shipments.scanned > 0) {
        console.log(`[CronWorker] ShipmentUpdates: due=${shipments.scanned}, sent=${shipments.sent}, failed=${shipments.failed}`);
      }
      const trips = await expireTravelHolds();
      const tripUpdates = await retryTravelUpdates();
      if (trips.expired > 0 || tripUpdates.scanned > 0) {
        console.log(`[CronWorker] Travel: expiredHolds=${trips.expired}, updatesDue=${tripUpdates.scanned}, sent=${tripUpdates.sent}, failed=${tripUpdates.failed}`);
      }
      const gymHolds = await releaseUnpaidClassHolds();
      const gymReminders = await remindUpcomingSessions();
      const gymUpdates = await retryFitnessUpdates();
      if (gymHolds.released > 0 || gymReminders.reminded > 0 || gymUpdates.scanned > 0) {
        console.log(`[CronWorker] Fitness: releasedHolds=${gymHolds.released}, reminders=${gymReminders.reminded}, updatesDue=${gymUpdates.scanned}, sent=${gymUpdates.sent}, failed=${gymUpdates.failed}`);
      }
      const clinic = await retryAppointmentUpdates();
      if (clinic.scanned > 0) {
        console.log(`[CronWorker] AppointmentUpdates: due=${clinic.scanned}, sent=${clinic.sent}, failed=${clinic.failed}`);
      }
      if (expired > 0 || updates.scanned > 0) {
        console.log(
          `[CronWorker] BookingUpkeep: expiredHolds=${expired}, updatesDue=${updates.scanned}, sent=${updates.sent}, failed=${updates.failed}`
        );
      }
    });
  }

  if (!isRunning) return;

  if (now - lastBookingReminderAt >= BOOKING_REMINDER_INTERVAL_MS) {
    lastBookingReminderAt = now;
    await runWithLock(
      `cron:booking_reminders:${BOOKING_REMINDER_HOURS_AHEAD}h`,
      1500,
      "BookingReminders",
      async () => {
        // One after the other: both record on the same bookings.
        const report24h = await scanAndSendUpcomingBookingReminders(BOOKING_REMINDER_HOURS_AHEAD);
        const report2h = await scanAndSendUpcomingBookingReminders(2);
        for (const [name, clinic] of [["AppointmentReminders", await sendAppointmentReminders()], ["FollowUpReminders", await sendFollowUpReminders()]] as const) {
          if (clinic.scanned > 0) console.log(`[CronWorker] ${name}: scanned=${clinic.scanned}, sent=${clinic.sent}, failed=${clinic.failed}`);
        }
        for (const report of [report24h, report2h]) {
          if (report.scanned > 0 || report.sent > 0 || report.failed > 0) {
            console.log(
              `[CronWorker] BookingReminders (${report.hoursAhead}h): scanned=${report.scanned}, sent=${report.sent}, skipped=${report.skippedAlreadySent + report.skippedNoPhone}, failed=${report.failed}`
            );
          }
        }
      }
    );
  }

  if (now - lastSalonRebookNudgeAt >= SALON_REBOOK_NUDGE_INTERVAL_MS) {
    lastSalonRebookNudgeAt = now;
    await runWithLock("cron:salon_rebook_nudge", 1800, "SalonRebookNudge", async () => {
      const rebook = await scanAndSendOverdueRebookingNudges(28, 45);
      if (rebook.sent > 0 || rebook.failed > 0) {
        console.log(
          `[CronWorker] SalonRebookNudge: scanned=${rebook.scanned}, sent=${rebook.sent}, skipped=${rebook.skipped}, failed=${rebook.failed}`
        );
      }
    });
  }

  if (!isRunning) return;

  if (now - lastViewingReminderAt >= VIEWING_REMINDER_INTERVAL_MS) {
    lastViewingReminderAt = now;
    await runWithLock("cron:viewing_reminders", 1500, "ViewingReminders", async () => {
      const report = await sendViewingReminders();
      if (report.sent > 0 || report.failed > 0) {
        console.log(`[CronWorker] ViewingReminders: sent=${report.sent}, failed=${report.failed}`);
      }
    });
  }

  if (now - lastTravelReminderAt >= TRAVEL_REMINDER_INTERVAL_MS) {
    lastTravelReminderAt = now;
    await runWithLock(
      "cron:travel_reminders",
      1500,
      "TravelReminders",
      async () => {
        const report = await scanAndSendTravelReminders();
        if (
          report.balanceScanned > 0 ||
          report.balanceSent > 0 ||
          report.preDepartureScanned > 0 ||
          report.preDepartureSent > 0 ||
          report.failed > 0
        ) {
          console.log(
            `[CronWorker] TravelReminders: balanceSent=${report.balanceSent}/${report.balanceScanned}, preDepartureSent=${report.preDepartureSent}/${report.preDepartureScanned}, skipped=${report.skippedAlreadySent}, failed=${report.failed}`
          );
        }
      }
    );
  }

  if (!isRunning) return;

  if (now - lastWeeklyDigestAt >= WEEKLY_DIGEST_INTERVAL_MS) {
    lastWeeklyDigestAt = now;
    await runWithLock(
      "cron:weekly_learning_impact_digest",
      1800,
      "WeeklyLearningDigest",
      async () => {
        const res = await deliverWeeklyLearningImpactDigests();
        if (res.notificationsCreated > 0 || res.companiesProcessed > 0) {
          console.log(
            `[CronWorker] WeeklyLearningDigest (${res.weekKey}): companies=${res.companiesProcessed}, created=${res.notificationsCreated}, skipped=${res.skippedDuplicates}`
          );
        }
      }
    );
  }

  if (!isRunning) return;

  if (now - lastFitnessExpiryAt >= FITNESS_EXPIRY_INTERVAL_MS) {
    lastFitnessExpiryAt = now;
    await runWithLock(
      "cron:fitness_expiry_reminders",
      1800,
      "FitnessExpiryReminders",
      async () => {
        const renewRes = await processAutoRenewMemberships().catch(() => ({ checked: 0, billedCount: 0 }));
        const expRes = await expirePastDueMemberships().catch(() => ({ checked: 0, expiredCount: 0 }));
        const companies = await prisma.fitnessMembership.findMany({
          where: { status: "ACTIVE" },
          select: { companyId: true },
          distinct: ["companyId"],
        });
        let totalChecked = 0;
        let totalSent = 0;
        for (const row of companies) {
          const res = await dispatchExpiringMembershipReminders(row.companyId, 7);
          totalChecked += res.checked;
          totalSent += res.sentCount;
        }
        if (totalChecked > 0 || totalSent > 0 || expRes.expiredCount > 0 || renewRes.billedCount > 0) {
          console.log(
            `[CronWorker] FitnessExpiryReminders: renewed=${renewRes.billedCount}, expired=${expRes.expiredCount}, tenants=${companies.length}, checked=${totalChecked}, sent=${totalSent}`
          );
        }
      }
    );
  }

  if (!isRunning) return;

  if (now - lastAutomotiveRetentionAt >= AUTOMOTIVE_RETENTION_INTERVAL_MS) {
    lastAutomotiveRetentionAt = now;
    await runWithLock(
      "cron:automotive_service_reminders",
      300,
      "AutomotiveServiceReminders",
      async () => {
        const res = await scanAndSendDueServiceReminders(100);
        if (res.scanned > 0) {
          console.log(
            `[CronWorker] AutomotiveServiceReminders: scanned=${res.scanned}, sent=${res.sent}, failed=${res.failed}`
          );
        }
      }
    );
  }

  if (!isRunning) return;

  if (now - lastFinanceLegalReminderAt >= FITNESS_EXPIRY_INTERVAL_MS) {
    lastFinanceLegalReminderAt = now;
    await runWithLock(
      "cron:finance_legal_reminders",
      300,
      "FinanceLegalReminders",
      async () => {
        const res = await runFinanceLegalReminderSweep();
        if (res.contractsChecked > 0 || res.complianceChecked > 0) {
          console.log(
            `[CronWorker] FinanceLegalReminders: contracts=${res.contractsChecked}, compliance=${res.complianceChecked}, alerts=${res.alertsEmitted}`
          );
        }
      }
    );
  }

  if (!isRunning) return;

  if (now - lastPropertyRentAutomationAt >= FITNESS_EXPIRY_INTERVAL_MS) {
    lastPropertyRentAutomationAt = now;
    await runWithLock(
      "cron:property_rent_automation",
      300,
      "PropertyRentAutomation",
      async () => {
        const res = await runPropertyRentAutomationSweep();
        if (
          res.invoicesGenerated > 0 ||
          res.invoicesMarkedOverdue > 0 ||
          res.leasesFlaggedExpiring > 0 ||
          res.remindersSent > 0 ||
          res.errors.length > 0
        ) {
          console.log(
            `[CronWorker] PropertyRentAutomation: leases=${res.leasesScanned}, generated=${res.invoicesGenerated}, expiring=${res.leasesFlaggedExpiring}, overdue=${res.invoicesMarkedOverdue}, reminders=${res.remindersSent}, errors=${res.errors.length}`
          );
        }
      }
    );
  }

  if (!isRunning) return;

  if (now - lastLmsInactivityNudgeAt >= LMS_INACTIVITY_NUDGE_INTERVAL_MS) {
    lastLmsInactivityNudgeAt = now;
    await runWithLock(
      "cron:lms_inactivity_nudge",
      600,
      "LmsInactivityNudge",
      async () => {
        const res = await runLmsInactivityNudgeJob({});
        if (res.scanned > 0 || res.nudged > 0) {
          console.log(
            `[CronWorker] LmsInactivityNudge: companies=${res.companiesChecked}, scanned=${res.scanned}, nudged=${res.nudged}, skipped=${res.skippedExisting}`
          );
        }
      }
    );
  }

  if (!isRunning) return;

  const nowDate = new Date(now);
  const todayUtcKey = nowDate.toISOString().slice(0, 10);
  if (
    nowDate.getUTCHours() >= PACKAGE_RENEWAL_CRON_HOUR_UTC &&
    lastPackageRenewalDateKey !== todayUtcKey
  ) {
    lastPackageRenewalDateKey = todayUtcKey;
    const dailyDoneKey = `cron:package_renewals:done:${todayUtcKey}`;
    let alreadyDoneToday = false;
    if (isRedisAvailable()) {
      try {
        alreadyDoneToday = Boolean(await redisConnection.get(dailyDoneKey));
      } catch {
        // Proceed with distributed lock + DB-level idempotency if Redis read fails
      }
    }

    if (!alreadyDoneToday) {
      await runWithLock(
        `cron:package_renewals:${todayUtcKey}`,
        1800,
        "PackageRenewals",
        async () => {
          const summary = await processDuePackageRenewals();
          if (isRedisAvailable()) {
            await redisConnection.set(dailyDoneKey, new Date().toISOString(), "EX", 90_000).catch(() => {});
          }
          if (
            summary.expiredPackages > 0 ||
            summary.renewalsProcessed > 0 ||
            summary.expiryRemindersSent > 0 ||
            summary.errors.length > 0
          ) {
            console.log(
              `[CronWorker] PackageRenewals (${todayUtcKey}): expired=${summary.expiredPackages}, dueSubs=${summary.dueSubscriptions}, renewed=${summary.renewalsProcessed}, skipped=${summary.skippedAlreadyProcessed}, reminders=${summary.expiryRemindersSent}, errors=${summary.errors.length}`
            );
          }
        }
      );
    }
  }
}

export async function startCronLoop(): Promise<void> {
  isRunning = true;
  console.log("🚀 Starting SalesmanPro Lightweight Cron Worker...");
  console.log(
    `   Schedules: BlogPublish=5m | BenefitExpiry=5m | EventPendingExpiry=15m | BookingReminders=30m (${BOOKING_REMINDER_HOURS_AHEAD}h ahead) | TravelReminders=30m | WeeklyLearningDigest=6h | FitnessExpiryReminders=6h | AutomotiveServiceReminders=24h | PackageRenewals=daily@${String(PACKAGE_RENEWAL_CRON_HOUR_UTC).padStart(2, "0")}:00UTC`
  );

  await runTick();

  while (isRunning) {
    await new Promise((resolve) => setTimeout(resolve, TICK_INTERVAL_MS));
    if (!isRunning) break;
    await runTick();
  }

  console.log("✅ [CronWorker] Stopped gracefully.");
}

export function stopCronLoop(): void {
  isRunning = false;
}

if (require.main === module) {
  process.on("unhandledRejection", (reason: any) => {
    console.error("⚠️ [CronWorker] Unhandled Rejection (non-fatal):", reason?.message || reason);
  });

  process.on("uncaughtException", (error: Error) => {
    console.error("🚨 [CronWorker] Uncaught Exception:", error.message);
    setTimeout(() => process.exit(1), 5000);
  });

  const shutdown = (signal: string) => {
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

