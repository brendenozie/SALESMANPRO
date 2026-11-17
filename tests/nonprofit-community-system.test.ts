import assert from "assert";
import fs from "fs";
import path from "path";
import { hasNonprofitCapability } from "../lib/nonprofit/permissions";
import { generateReferenceCode } from "../lib/nonprofit/audit";
import prisma from "../server/db/prismadb";

async function runTests() {
  console.log("Running Non-Profit & Community Management System Verification Suite...\n");

  // 1. RBAC & Segregation of Duties Tests
  assert.strictEqual(hasNonprofitCapability({ role: "USER" }, "DONATION_FINANCE"), false, "USER must not access DONATION_FINANCE");
  assert.strictEqual(hasNonprofitCapability({ role: "CONSUMER" }, "BENEFICIARY_PII"), false, "CONSUMER must not access BENEFICIARY_PII");
  assert.strictEqual(hasNonprofitCapability({ role: "CASE_WORKER" }, "BENEFICIARY_PII"), true, "CASE_WORKER must access BENEFICIARY_PII");
  assert.strictEqual(hasNonprofitCapability({ role: "CASE_WORKER" }, "DONATION_FINANCE"), false, "CASE_WORKER must not access DONATION_FINANCE");
  assert.strictEqual(hasNonprofitCapability({ role: "FINANCE_OFFICER" }, "DONATION_FINANCE"), true, "FINANCE_OFFICER must access DONATION_FINANCE");
  assert.strictEqual(hasNonprofitCapability({ role: "FINANCE_OFFICER" }, "BENEFICIARY_PII"), false, "FINANCE_OFFICER must not access BENEFICIARY_PII");
  assert.strictEqual(hasNonprofitCapability({ role: "VOLUNTEER_COORDINATOR" }, "VOLUNTEER_MANAGE"), true, "VOLUNTEER_COORDINATOR must access VOLUNTEER_MANAGE");
  assert.strictEqual(hasNonprofitCapability({ role: "GROUP_LEADER" }, "COMMUNITY_MODERATE"), true, "GROUP_LEADER must access COMMUNITY_MODERATE");
  assert.strictEqual(hasNonprofitCapability({ role: "ADMIN" }, "ORG_SETTINGS"), true, "ADMIN must access ORG_SETTINGS");
  console.log("[PASS] 1. RBAC & Segregation of Duties checks passed.");

  // 2. Reference Code Uniqueness Tests
  const rcp1 = generateReferenceCode("RCP");
  const rcp2 = generateReferenceCode("RCP");
  assert.ok(rcp1.startsWith(`RCP-${new Date().getFullYear()}-`), "Receipt code format invalid");
  assert.notStrictEqual(rcp1, rcp2, "Generated reference codes must be unique");
  console.log("[PASS] 2. Reference code generation & uniqueness passed.");

  // 3. Prisma Client Model Availability Tests
  const expectedDelegates = [
    "nonprofitOrgProfile",
    "nonprofitProgram",
    "projectMilestone",
    "nonprofitMember",
    "volunteerProfile",
    "volunteerOpportunity",
    "volunteerAssignment",
    "communityGroup",
    "communityGroupMember",
    "communityPost",
    "beneficiary",
    "assistanceRecord",
    "grant",
    "impactIndicator",
    "governanceMeeting",
    "campaign",
    "donation",
    "donor",
    "project",
  ];
  for (const delegate of expectedDelegates) {
    assert.ok((prisma as any)[delegate], `Missing Prisma delegate: ${delegate}`);
  }
  console.log("[PASS] 3. All 19 Prisma Nonprofit & Community delegates verified.");

  // 4. Route & Navigation Integrity Tests
  const requiredRoutes = [
    "app/admin/[slug]/nonprofit-settings/page.tsx",
    "app/admin/[slug]/donations/page.tsx",
    "app/admin/[slug]/donors/page.tsx",
    "app/admin/[slug]/campaigns/page.tsx",
    "app/admin/[slug]/projects/page.tsx",
    "app/admin/[slug]/members/page.tsx",
    "app/admin/[slug]/volunteers/page.tsx",
    "app/admin/[slug]/community-groups/page.tsx",
    "app/admin/[slug]/beneficiaries/page.tsx",
    "app/admin/[slug]/grants/page.tsx",
    "app/admin/[slug]/impact/page.tsx",
    "app/admin/[slug]/governance/page.tsx",
    "app/admin/[slug]/nonprofit-reports/page.tsx",
    "app/site/[slug]/nonprofit/donate/page.tsx",
    "app/site/[slug]/nonprofit/membership/page.tsx",
    "app/site/[slug]/nonprofit/volunteer/page.tsx",
    "app/site/[slug]/nonprofit/groups/page.tsx",
    "app/site/[slug]/nonprofit/profile/page.tsx",
  ];
  for (const rel of requiredRoutes) {
    const abs = path.join(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `Missing required route file: ${rel}`);
  }
  console.log(`[PASS] 4. All ${requiredRoutes.length} Admin & Public routes verified on disk.`);

  // 5. Security Static Audit: Ensure no unscoped `admin:campaigns:` cache key or mock `Alice Smith` remains
  const donorsUi = fs.readFileSync(path.join(process.cwd(), "app/admin/[slug]/donors/DonorManagementPage.tsx"), "utf8");
  assert.ok(!donorsUi.includes("Alice Smith"), "Mock donor Alice Smith must not exist in DonorManagementPage.tsx");

  const campaignsApi = fs.readFileSync(path.join(process.cwd(), "app/api/admin/campaigns/route.ts"), "utf8");
  assert.ok(campaignsApi.includes("companyId"), "Campaigns API must enforce companyId scoping");
  assert.ok(!campaignsApi.includes("admin:campaigns:"), "Campaigns API must not use global unscoped cache key");

  const donationsApi = fs.readFileSync(path.join(process.cwd(), "app/api/admin/donations/route.ts"), "utf8");
  assert.ok(donationsApi.includes("requireTenant: true"), "Donations API must enforce requireTenant: true");

  const donationsIdApi = fs.readFileSync(path.join(process.cwd(), "app/api/admin/donations/[id]/route.ts"), "utf8");
  assert.ok(!donationsIdApi.includes("...rest"), "Donations [id] API must not allow ...rest mass assignment");
  console.log("[PASS] 5. Security, tenant-isolation & anti-mock static assertions passed.");

  // 6. Payment Gateway & Webhook Settlement Integration Assertions
  const paystackWebhook = fs.readFileSync(path.join(process.cwd(), "app/api/webhooks/paystack/route.ts"), "utf8");
  assert.ok(paystackWebhook.includes("NONPROFIT_DONATION") && paystackWebhook.includes("reconcileNonprofitDonation"), "Paystack webhook must reconcile nonprofit donations");

  const mpesaHandler = fs.readFileSync(path.join(process.cwd(), "lib/whatsapp/payments/mpesaCallbackHandler.ts"), "utf8");
  assert.ok(mpesaHandler.includes("reconcileNonprofitDonation"), "M-Pesa callback handler must reconcile nonprofit donations");

  const donateRoute = fs.readFileSync(path.join(process.cwd(), "app/api/site/[slug]/nonprofit/donate/route.ts"), "utf8");
  assert.ok(donateRoute.includes("resolvePaymentCredentials") && donateRoute.includes("executeStkPush") && donateRoute.includes("initializePaystackTransaction"), "Public donate route must use existing SalesmanPro payment resolver, M-Pesa, and Paystack services");
  console.log("[PASS] 6. M-Pesa & Paystack webhook settlement integration assertions passed.");

  console.log("\nALL NON-PROFIT & COMMUNITY SYSTEM VERIFICATION TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
