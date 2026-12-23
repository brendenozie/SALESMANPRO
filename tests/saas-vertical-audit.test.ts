import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function run() {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    try {
      fn();
      console.log(`PASS: ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`FAIL: ${name}\n  ${err?.message || err}`);
      process.exitCode = 1;
    }
  };

  test("saas-dashboard/page.tsx uses real getSaaSDashboardData with no hardcoded demo data", () => {
    const src = readRel("app/admin/[slug]/saas-dashboard/page.tsx");
    assert.ok(src.includes("getSaaSDashboardData"), "Missing getSaaSDashboardData");
    assert.ok(!src.includes("2543"), "Found hardcoded dummy totalUsers 2543");
    assert.ok(!src.includes("1890"), "Found hardcoded dummy activeSubscriptions 1890");
    assert.ok(!src.includes("98760"), "Found hardcoded dummy monthlyRevenue 98760");
    assert.ok(!src.includes("Sophia K."), "Found hardcoded dummy activity Sophia K.");
  });

  test("SaaSDashboardClient uses global theme and valid /listings link without local toggle", () => {
    const src = readRel("components/admin/SaaSDashboardClient.tsx");
    assert.ok(!src.includes("ChartTwo"), "Still imports hardcoded ChartTwo");
    assert.ok(!src.includes("ChartThree"), "Still imports hardcoded ChartThree");
    assert.ok(!src.includes("${baseAdmin}/products"), "Still links to non-existent /products route");
    assert.ok(src.includes("${baseAdmin}/listings"), "Missing /listings link for SaaS products");
    assert.ok(!src.includes("localStorage.setItem(\"theme\""), "Must not implement local theme toggle");
    assert.ok(src.includes("useTheme"), "Must integrate with global theme");
  });

  test("saas-plans/page.tsx and PlansClient.tsx enforce tenant scoping and valid /api/admin/plan endpoints", () => {
    const pageSrc = readRel("app/admin/[slug]/saas-plans/page.tsx");
    assert.ok(pageSrc.includes("where: { companyId }"), "Plans query missing companyId filter");
    assert.ok(pageSrc.includes("prisma.subscriptionCompany.count({ where: subWhere })"), "Subscription count missing tenant filter");

    const clientSrc = readRel("app/admin/[slug]/saas-plans/PlansClient.tsx");
    assert.ok(!clientSrc.includes("/plans/${editPlan.id}"), "Still calls 404 /api/plans/:id");
    assert.ok(clientSrc.includes("/admin/plan/${editPlan.id}"), "Missing /api/admin/plan/:id");
    assert.ok(clientSrc.includes("/admin/plan`"), "Missing /api/admin/plan POST");
  });

  test("saas-users/page.tsx and UsersClient.tsx enforce tenant scoping and valid /api/admin/plan endpoint", () => {
    const pageSrc = readRel("app/admin/[slug]/saas-users/page.tsx");
    assert.ok(pageSrc.includes("companyId,"), "Users query missing companyId filter");
    assert.ok(!pageSrc.includes("where.subscription ="), "Invalid singular Prisma relation where.subscription");

    const clientSrc = readRel("app/admin/[slug]/saas-users/UsersClient.tsx");
    assert.ok(!clientSrc.includes("/admin/plans?"), "Still calls 404 /api/admin/plans");
    assert.ok(clientSrc.includes("/admin/plan?"), "Missing /api/admin/plan");
  });

  test("saas-billing/page.tsx and BillingClient.tsx use direct Prisma queries and wired refetch handlers", () => {
    const pageSrc = readRel("app/admin/[slug]/saas-billing/page.tsx");
    assert.ok(pageSrc.includes("prisma.billingTransaction.findMany"), "Missing direct billingTransaction query");
    assert.ok(pageSrc.includes("prisma.invoice.findMany"), "Missing direct invoice query");

    const clientSrc = readRel("app/admin/[slug]/saas-billing/BillingClient.tsx");
    assert.ok(clientSrc.includes("const handleRefetchTransactions"), "handleRefetchTransactions still commented out");
    assert.ok(clientSrc.includes("const handleRefetchInvoices"), "handleRefetchInvoices still commented out");
  });

  test("subscriptionpayments/page.tsx enforces tenant isolation for non-super-admins", () => {
    const src = readRel("app/admin/[slug]/subscriptionpayments/page.tsx");
    assert.ok(src.includes("companyId: company.id"), "Missing companyId tenant scoping");
  });

  test("SaaS APIs enforce requireTenant, valid Prisma models, and no GET parseJsonBody bug", () => {
    const usersApi = readRel("app/api/admin/users/route.ts");
    assert.ok(usersApi.includes("requireTenant: true"), "users API missing requireTenant");
    const getSection = usersApi.split("async function handleGET")[1].split("async function handlePOST")[0];
    assert.ok(!getSection.includes("parseJsonBody"), "handleGET must not call parseJsonBody");

    const usersIdApi = readRel("app/api/admin/users/[id]/route.ts");
    assert.ok(usersIdApi.includes("requireTenant: true"), "users/[id] API missing requireTenant");

    const txnsApi = readRel("app/api/admin/billing/transactions/route.ts");
    assert.ok(!txnsApi.includes("context.params.slug"), "transactions API still uses invalid context.params.slug");
    assert.ok(txnsApi.includes("requireTenant: true"), "transactions API missing requireTenant");

    const invApi = readRel("app/api/admin/billing/invoices/route.ts");
    assert.ok(!invApi.includes("patientInvoices"), "invoices API still queries healthcare patientInvoices");
    assert.ok(invApi.includes("prisma.invoice.findMany"), "invoices API missing prisma.invoice");

    const subCompIdApi = readRel("app/api/admin/subscriptions-companies/[id]/route.ts");
    const putSection = subCompIdApi.split("async function handlePUT")[1].split("async function handleDELETE")[0];
    assert.ok(putSection.includes("Access denied"), "subscriptions-companies/[id] PUT missing tenant ownership check");

    const payCompApi = readRel("app/api/admin/payments-companies/route.ts");
    assert.ok(payCompApi.includes("requireTenant: true"), "payments-companies API missing requireTenant");
    assert.ok(payCompApi.includes("where.subscription"), "payments-companies API missing tenant filter on subscription");
  });

  test("CATEGORY_MENUS.ts includes SaaS Products link for SaaS & Web Apps", () => {
    const menusSrc = readRel("constant/CATEGORY_MENUS.ts");
    const saasBlock = menusSrc.split('"SaaS & Web Apps": filterTiers([')[1].split("Dashboards: filterTiers([")[0];
    assert.ok(saasBlock.includes("/listings"), "SaaS & Web Apps menu missing /listings link");
  });

  test("World-class SaaS capabilities: MRR Waterfall, Cohorts, Anomaly Alerts, Board Export, 360 Drawer, Dunning, Licenses, and Live Storefront Sync", () => {
    const svcSrc = readRel("lib/saas/saasDashboardService.ts");
    assert.ok(svcSrc.includes("mrrWaterfall"), "Missing MRR Waterfall computation");
    assert.ok(svcSrc.includes("cohortRetention"), "Missing Cohort Retention matrix");
    assert.ok(svcSrc.includes("anomalyAlerts"), "Missing Anomaly Alerts");

    const dashSrc = readRel("components/admin/SaaSDashboardClient.tsx");
    assert.ok(dashSrc.includes("Subscriber360Drawer"), "Missing Subscriber360Drawer in dashboard");
    assert.ok(dashSrc.includes("handleExportCsv"), "Missing CSV board pack export");
    assert.ok(dashSrc.includes("window.print()"), "Missing PDF/print board report");

    const drawerSrc = readRel("components/admin/Subscriber360Drawer.tsx");
    assert.ok(drawerSrc.includes("/360"), "Drawer missing 360 endpoint call");
    assert.ok(drawerSrc.includes("/actions"), "Drawer missing lifecycle actions call");
    assert.ok(drawerSrc.includes("/api/admin/saas-licenses"), "Drawer missing license provisioning call");

    const api360 = readRel("app/api/admin/subscriptions-companies/[id]/360/route.ts");
    assert.ok(api360.includes("requireTenant: true"), "360 API missing requireTenant");

    const apiActions = readRel("app/api/admin/subscriptions-companies/[id]/actions/route.ts");
    assert.ok(apiActions.includes("UPGRADE_DOWNGRADE"), "Actions API missing UPGRADE_DOWNGRADE");
    assert.ok(apiActions.includes("SEND_DUNNING_REMINDER"), "Actions API missing SEND_DUNNING_REMINDER");

    const apiLicenses = readRel("app/api/admin/saas-licenses/route.ts");
    assert.ok(apiLicenses.includes("requireTenant: true"), "Licenses API missing requireTenant");

    const dunningCron = readRel("app/api/cron/subscriptions/dunning/route.ts");
    assert.ok(dunningCron.includes("gracePeriodEndsAt"), "Dunning cron missing gracePeriodEndsAt enforcement");

    const saasSite = readRel("components/site/layouts/SaaSLayout/body/SaasSite.tsx");
    assert.ok(saasSite.includes("/api/plans?companyId="), "SaaSLayout missing live plans sync");
  });

  test("Public SDK license verify, webhook license sync, and customer self-service portal", () => {
    const verifyApi = readRel("app/api/public/licenses/verify/route.ts");
    assert.ok(verifyApi.includes("SEAT_LIMIT_EXCEEDED"), "Missing seatLimit enforcement");
    assert.ok(verifyApi.includes("apiCallsThisMonth"), "Missing API usage metering");

    const licenseSync = readRel("lib/saas/licenseSync.ts");
    assert.ok(licenseSync.includes("RESTORE_ACTIVE"), "Missing RESTORE_ACTIVE sync");
    assert.ok(licenseSync.includes("SUSPEND_EXPIRED"), "Missing SUSPEND_EXPIRED sync");

    const mpesaCb = readRel("app/api/subscriptions/mpesa/callback/route.ts");
    assert.ok(mpesaCb.includes("settleMpesaPayment"), "M-Pesa callback must confirm with Safaricom");
    const settle = readRel("lib/subscriptions/settleMpesaPayment.ts");
    assert.ok(settle.includes("applyLicenseStatusSync"), "M-Pesa callback missing license sync");
    assert.ok(settle.includes("gracePeriodEndsAt: null"), "M-Pesa callback missing gracePeriodEndsAt clear");

    const approveApi = readRel("app/api/admin/subscriptions-payments/[id]/approve/route.ts");
    assert.ok(approveApi.includes("applyLicenseStatusSync"), "Approve API missing license sync");

    const dunningCron = readRel("app/api/cron/subscriptions/dunning/route.ts");
    assert.ok(dunningCron.includes("applyLicenseStatusSync"), "Dunning cron missing license suspend sync");

    const portalApi = readRel("app/api/site/[slug]/saas/my-subscription/route.ts");
    assert.ok(portalApi.includes("SWITCH_PLAN"), "Self-service API missing SWITCH_PLAN");
    assert.ok(portalApi.includes("RETRY_PAYMENT"), "Self-service API missing RETRY_PAYMENT");

    const portalPage = readRel("app/site/[slug]/saas/profile/page.tsx");
    assert.ok(portalPage.includes("my-subscription"), "Profile portal missing my-subscription fetch");
    assert.ok(portalPage.includes("License Keys"), "Profile portal missing License Keys tab");

    const checkoutApi = readRel("app/api/site/[slug]/saas/checkout/route.ts");
    assert.ok(checkoutApi.includes("sp_live_"), "Checkout API missing auto-provisioned license key");
    assert.ok(checkoutApi.includes("retryPaymentId"), "Checkout API missing retryPaymentId support");

    const checkoutPage = readRel("app/site/[slug]/saas/checkout/page.tsx");
    assert.ok(checkoutPage.includes("SaaSPlanCheckoutClient"), "Checkout page missing SaaSPlanCheckoutClient");
  });

  console.log(`\nTotal passed: ${passed}`);
}

run();
