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
  ]) {
    assert(serviceSrc.includes(`export async function ${fn}`), `fitnessService missing ${fn}`);
  }

  console.log("✅ All SalesmanPro Gym & Fitness verification checks passed!");
}

run();
