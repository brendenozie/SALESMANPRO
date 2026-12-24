import assert from "assert";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function run() {
  console.log("Running SalesmanPro Gym & Fitness System Verification Suite...");

  // 1. Tenant isolation & auth checks on fitness APIs
  const tenantSecuredApis = [
    "app/api/admin/fitness-memberships/route.ts",
    "app/api/admin/fitness-memberships/[id]/route.ts",
    "app/api/admin/fitness-memberships/plans/route.ts",
    "app/api/admin/fitness-memberships/plans/[id]/route.ts",
    "app/api/admin/fitness-equipment/route.ts",
    "app/api/admin/fitness-equipment/[id]/route.ts",
    "app/api/admin/fitness-equipment/maintenance/route.ts",
    "app/api/admin/fitness-clients/route.ts",
    "app/api/admin/fitness-clients/[clientId]/route.ts",
    "app/api/admin/fitness-bookings/route.ts",
    "app/api/admin/fitness-bookings/[bookingId]/route.ts",
    "app/api/admin/dashboard/fitness/[slug]/route.ts",
    "app/api/admin/fitness-workouts/route.ts",
    "app/api/admin/fitness-memberships/reminders/route.ts",
    "app/api/admin/fitness-assessments/route.ts",
    "app/api/admin/fitness-report/route.ts",
    "app/api/admin/fitness-settings/route.ts",
    "app/api/admin/fitness-classes/route.ts",
    "app/api/admin/fitness-classes/[programId]/route.ts",
    "app/api/admin/trainers/route.ts",
    "app/api/admin/trainers/[trainerId]/route.ts",
    "app/api/admin/trainers/payouts/route.ts",
    "app/api/admin/fitness-class-schedules/route.ts",
    "app/api/admin/fitness-retention/route.ts",
    "app/api/admin/fitness-report/[id]/route.ts",
    "app/api/admin/fitness-settings/[showingId]/route.ts",
    "app/api/admin/fitness-curriculum/route.ts",
    "app/api/admin/fitness-curriculum/[id]/route.ts",
    "app/api/admin/fitness-curriculum/[id]/curriculum/route.ts",
  ];

  for (const apiPath of tenantSecuredApis) {
    const src = read(apiPath);
    assert(
      src.includes("requireTenant: true"),
      `Expected ${apiPath} to enforce requireTenant: true`
    );
    assert(
      src.includes("requireAuth: true"),
      `Expected ${apiPath} to enforce requireAuth: true`
    );
  }

  // 2. Payment endpoint is no longer a fake stub
  const paySrc = read("app/api/shop/serviceFitnessOrders/pay/route.ts");
  assert(paySrc.includes("processOrderPayment"), "pay/route.ts must call processOrderPayment");
  assert(paySrc.includes("requireIdempotency: true"), "pay/route.ts must enforce idempotency");
  assert(!paySrc.includes("// Process Stripe, PayPal, M-Pesa etc."), "pay/route.ts must not contain stub comment");

  // 3. No mock charts or placeholder UIs remain
  const dashClient = read("components/admin/FitnessDashboardClient.tsx");
  assert(!dashClient.includes("MockCheckInTrends"), "FitnessDashboardClient must not use MockCheckInTrends");
  assert(!dashClient.includes("MockClassAttendance"), "FitnessDashboardClient must not use MockClassAttendance");

  const reportsClient = read("app/admin/[slug]/fitness-reports/ReportsClient.tsx");
  assert(!reportsClient.includes("Chart Component Goes Here"), "ReportsClient must not contain placeholder chart text");

  const settingsView = read("app/site/[slug]/fitness/profile/components/dashboard/Views/SettingsView.tsx");
  assert(!settingsView.includes("james@example.com"), "Member SettingsView must not contain hardcoded James Doe data");

  // 4. Required admin pages exist
  const requiredPages = [
    "app/admin/[slug]/fitness-memberships/page.tsx",
    "app/admin/[slug]/fitness-check-in/page.tsx",
    "app/admin/[slug]/fitness-workouts/page.tsx",
    "app/admin/[slug]/fitness-equipment/page.tsx",
    "app/admin/[slug]/fitness-trainer-portal/page.tsx",
    "app/admin/[slug]/fitness-check-in/kiosk/page.tsx",
    "app/site/[slug]/fitness/trainers/page.tsx",
    "app/api/cron/fitness-expiry-reminders/route.ts",
    "app/api/site/[slug]/fitness/progress/route.ts",
  ];
  for (const pagePath of requiredPages) {
    assert(fs.existsSync(path.join(ROOT, pagePath)), `Missing admin page: ${pagePath}`);
  }

  // 5. fitnessService exports core lifecycle & check-in functions
  const serviceSrc = read("server/services/fitnessService.ts");
  for (const fn of [
    "createConsumerMembership",
    "updateMembershipStatus",
    "performGymCheckIn",
    "verifyEntitlement",
    "getFitnessReportData",
    "getFitnessDashboardMetrics",
    "dispatchExpiringMembershipReminders",
    "expirePastDueMemberships",
    "listClassSchedules",
    "createClassSchedule",
    "bookClassWithCapacity",
    "cancelBookingAndPromoteWaitlist",
    "markBookingAttendance",
    "getTrainerPayoutSummary",
    "getAtRiskMembers",
    "sendWinBackCampaign",
  ]) {
    assert(serviceSrc.includes(`export async function ${fn}`), `fitnessService missing ${fn}`);
  }

  // 6. POS Membership integration & entitlement gating
  const servicePosSrc = read("app/admin/[slug]/service-pos/page.tsx");
  assert(servicePosSrc.includes("MEMBERSHIP_PLAN:"), "service-pos must expose MembershipPlans in catalog");

  const serviceOrdersSrc = read("app/api/shop/serviceOrders/route.ts");
  assert(serviceOrdersSrc.includes("createConsumerMembership"), "serviceOrders must activate FitnessMembership on paid plan");

  const listingViewSrc = read("app/site/[slug]/fitness/listings/[id]/FitnessWellnessView.tsx");
  assert(listingViewSrc.includes("/api/fitness/entitlements/verify"), "FitnessWellnessView must verify entitlements");

  // 7. P3: PM2 cron-worker schedule, workout logs & fitness assessments
  const cronWorkerSrc = read("workers/cron-worker.ts");
  assert(cronWorkerSrc.includes("dispatchExpiringMembershipReminders"), "workers/cron-worker.ts must schedule dispatchExpiringMembershipReminders");
  assert(cronWorkerSrc.includes("cron:fitness_expiry_reminders"), "workers/cron-worker.ts must use distributed Redis lock for fitness expiry reminders");

  const schemaSrc = read("prisma/schema.prisma");
  assert(schemaSrc.includes("model FitnessWorkoutLog"), "Prisma schema must define FitnessWorkoutLog");
  assert(schemaSrc.includes("model FitnessAssessment"), "Prisma schema must define FitnessAssessment");

  // 8. Global Light/Dark Theme integration (no local toggles, dark: classes present)
  const themedFitnessViews = [
    "components/admin/FitnessDashboardClient.tsx",
    "app/admin/[slug]/fitness-memberships/MembershipsClient.tsx",
    "app/admin/[slug]/fitness-check-in/CheckInClient.tsx",
    "app/admin/[slug]/fitness-reports/ReportsClient.tsx",
    "app/admin/[slug]/fitness-clients/ClientsClient.tsx",
    "app/admin/[slug]/fitness-equipment/EquipmentClient.tsx",
    "app/admin/[slug]/fitness-workouts/WorkoutsClient.tsx",
    "app/admin/[slug]/fitness-trainer-portal/TrainerPortalClient.tsx",
    "app/admin/[slug]/fitness-settings/SettingsClient.tsx",
  ];
  for (const viewPath of themedFitnessViews) {
    const src = read(viewPath);
    assert(src.includes("dark:"), `Expected ${viewPath} to support global dark: classes`);
    assert(!src.includes("setTheme("), `Expected ${viewPath} not to declare a competing theme toggle`);
  }

  // 9. Revenue field accuracy in fitness-report
  const reportApiSrc = read("app/api/admin/fitness-report/route.ts") + read("lib/fitness/reports.ts");
  assert(reportApiSrc.includes("totalFinalPrice"), "fitness-report must aggregate totalFinalPrice on CustomerOrder");
  assert(!reportApiSrc.includes("totalAmount"), "fitness-report must not query non-existent totalAmount on CustomerOrder");

  // 10. Dashboard data completeness
  const multiDashSrc = read("lib/multi-vertical-dashboard-service.ts");
  assert(multiDashSrc.includes("expiringSoonCount"), "getFitnessDashboardData must include expiringSoonCount");
  assert(multiDashSrc.includes("outstandingBalance"), "getFitnessDashboardData must include outstandingBalance");
  assert(multiDashSrc.includes("planDistribution"), "getFitnessDashboardData must include planDistribution");

  console.log("✅ All SalesmanPro Gym & Fitness verification checks passed!");
}

run();
