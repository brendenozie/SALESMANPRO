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

  // 7. Automated Lifecycle Notifications & PDF Receipt/Certificate Assertions
  const notifyLib = fs.readFileSync(path.join(process.cwd(), "lib/nonprofit/notifications.ts"), "utf8");
  assert.ok(notifyLib.includes("NotificationService.publishEvent") && notifyLib.includes("EmailService.sendEmail") && notifyLib.includes("sendOutboundProspectWhatsApp"), "Notification dispatcher must use existing NotificationService, EmailService, and WhatsApp outbound pipeline");

  const settlementLib = fs.readFileSync(path.join(process.cwd(), "lib/nonprofit/donationSettlement.ts"), "utf8");
  assert.ok(settlementLib.includes("dispatchNonprofitNotification"), "Donation settlement must trigger automated receipt notifications");

  const membersApi = fs.readFileSync(path.join(process.cwd(), "app/api/admin/nonprofit/members/route.ts"), "utf8");
  assert.ok(membersApi.includes("dispatchNonprofitNotification"), "Members API must trigger approval/rejection notifications");

  const volunteersApi = fs.readFileSync(path.join(process.cwd(), "app/api/admin/nonprofit/volunteers/route.ts"), "utf8");
  assert.ok(volunteersApi.includes("dispatchNonprofitNotification"), "Volunteers API must trigger review/assignment notifications");

  const profileUi = fs.readFileSync(path.join(process.cwd(), "app/site/[slug]/nonprofit/profile/page.tsx"), "utf8");
  assert.ok(profileUi.includes("downloadDonationReceiptPdf") && profileUi.includes("downloadMembershipCertificatePdf") && profileUi.includes("jspdf"), "Member portal must support PDF receipts & membership certificates via jspdf");
  console.log("[PASS] 7. Automated notifications & PDF receipt/certificate assertions passed.");

  // 8. Live DB + Webhook Round-Trip Verification (Non-Destructive Controlled Test)
  let testCompanyId: string | null = null;
  let testUserId: string | null = null;
  let testDonorId: string | null = null;
  let testCampaignId: string | null = null;
  let testDonationId: string | null = null;

  try {
    const existingCompany = await prisma.company.findFirst({ where: { deletedAt: null }, select: { id: true } });
    if (existingCompany) {
      testCompanyId = existingCompany.id;
      const testEmail = `nonprofit-e2e-${Date.now()}@test.local`;
      const user = await prisma.user.create({
        data: { email: testEmail, name: "E2E Sandbox Donor", role: "USER", companyId: testCompanyId },
      });
      testUserId = user.id;

      const donor = await prisma.donor.create({
        data: { userId: user.id, companyId: testCompanyId, name: "E2E Sandbox Donor", email: testEmail },
      });
      testDonorId = donor.id;

      const campaign = await prisma.campaign.create({
        data: { companyId: testCompanyId, name: "E2E Sandbox Campaign", goalAmount: 10000, currentAmount: 0, status: "ACTIVE" },
      });
      testCampaignId = campaign.id;

      const txRef = generateReferenceCode("DON");
      const donation = await prisma.donation.create({
        data: {
          companyId: testCompanyId,
          donorId: donor.id,
          userId: user.id,
          campaignId: campaign.id,
          donorName: "E2E Sandbox Donor",
          donorEmail: testEmail,
          amount: 2500,
          currency: "KES",
          paymentMethod: "MPESA",
          status: "PENDING",
          transactionId: txRef,
        },
      });
      testDonationId = donation.id;

      const { reconcileNonprofitDonation } = await import("../lib/nonprofit/donationSettlement");
      const settled = await reconcileNonprofitDonation({
        reference: txRef,
        donationId: donation.id,
        gateway: "MPESA",
        isSuccess: true,
        amountPaid: 2500,
        receiptNumber: "MPESA-E2E-001",
      });
      assert.strictEqual(settled.matched, true);
      assert.strictEqual(settled.alreadyProcessed, false);
      assert.strictEqual(settled.donation?.status, "SUCCESS");

      // Idempotency replay check
      const replay = await reconcileNonprofitDonation({
        reference: txRef,
        donationId: donation.id,
        gateway: "MPESA",
        isSuccess: true,
        amountPaid: 2500,
        receiptNumber: "MPESA-E2E-001",
      });
      assert.strictEqual(replay.alreadyProcessed, true, "Duplicate webhook replay must be idempotent");

      const updatedCampaign = await prisma.campaign.findUnique({ where: { id: campaign.id } });
      assert.strictEqual(updatedCampaign?.currentAmount, 2500, "Campaign currentAmount must increment exactly once");
      console.log("[PASS] 8. Live DB webhook settlement & idempotency round-trip passed.");
    }
  } catch (dbErr: any) {
    if (dbErr?.code === "P2010" || String(dbErr?.message || "").includes("10061")) {
      console.log("[SKIP] 8. Live DB round-trip skipped (local MongoDB 127.0.0.1:27017 is not running).");
    } else {
      throw dbErr;
    }
  } finally {
    if (testDonationId) await prisma.donation.delete({ where: { id: testDonationId } }).catch(() => {});
    if (testCampaignId) await prisma.campaign.delete({ where: { id: testCampaignId } }).catch(() => {});
    if (testDonorId) await prisma.donor.delete({ where: { id: testDonorId } }).catch(() => {});
    if (testUserId) await prisma.user.delete({ where: { id: testUserId } }).catch(() => {});
    await prisma.$disconnect();
  }

  console.log("\nALL NON-PROFIT & COMMUNITY SYSTEM VERIFICATION TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
