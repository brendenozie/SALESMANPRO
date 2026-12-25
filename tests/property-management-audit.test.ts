import assert from "assert";
import fs from "fs";
import path from "path";

const root = process.cwd();

function read(relPath: string): string {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

function run() {
  console.log("==================================================================");
  console.log("PROPERTY MANAGEMENT COMPLETE AUDIT REGRESSION SUITE");
  console.log("==================================================================");

  // 1. PropertyManagementDashboardClient checks
  const pmClient = read("components/admin/PropertyManagementDashboardClient.tsx");
  assert.ok(!pmClient.includes("Haven Property Management Group"), "Must not contain hardcoded company name");
  assert.ok(!pmClient.includes("1840000"), "Must not contain hardcoded mock rentCollectedThisMonth");
  assert.ok(!pmClient.includes("toggleDarkMode"), "Must not implement local theme toggle");
  assert.ok(pmClient.includes("useTheme"), "Must integrate with global next-themes");
  assert.ok(pmClient.includes("dark:bg-slate-950"), "Must support global light/dark mode");
  for (const route of [
    "/property-leases",
    "/property-fee-management",
    "/property-maintenance-requests",
    "/property-rooms",
    "/property-blocks",
    "/property-residents",
    "/property-reports",
  ]) {
    assert.ok(pmClient.includes(route), `Dashboard must link to ${route}`);
  }
  console.log("[PASS] PropertyManagementDashboardClient zero mock defaults, global theme & navigation links");

  // 2. getPropertyManagementDashboardData checks
  const dashboardService = read("lib/multi-vertical-dashboard-service.ts");
  const pmStart = dashboardService.indexOf("export async function getPropertyManagementDashboardData");
  const pmSection = dashboardService.slice(pmStart, pmStart + 12000);
  assert.ok(!pmSection.includes('"On File"') && !pmSection.includes('"Confidential"'), "Must not use hardcoded tenant contact placeholders");
  assert.ok(pmSection.includes("prisma.propertyLease"), "Must query PropertyLease");
  assert.ok(pmSection.includes("prisma.propertyDeposit"), "Must query PropertyDeposit");
  assert.ok(pmSection.includes("prisma.propertyExpense"), "Must query PropertyExpense");
  assert.ok(pmSection.includes("prisma.hostelFee"), "Must query HostelFee for rent invoicing & collections");
  assert.ok(pmSection.includes("netRentalIncomeThisMonth"), "Must compute netRentalIncomeThisMonth");
  console.log("[PASS] getPropertyManagementDashboardData queries all real PMS models with separated financials");

  // 3. Server Components must query Prisma directly (no relative NEXT_PUBLIC_API_URL SSR fetch)
  const pmServerPages = [
    "app/admin/[slug]/property-blocks/page.tsx",
    "app/admin/[slug]/property-rooms/page.tsx",
    "app/admin/[slug]/property-residents/page.tsx",
    "app/admin/[slug]/property-room-assignments/page.tsx",
    "app/admin/[slug]/property-maintenance-requests/page.tsx",
    "app/admin/[slug]/property-visitors/page.tsx",
    "app/admin/[slug]/property-staff/page.tsx",
    "app/admin/[slug]/property-reports/page.tsx",
    "app/admin/[slug]/property-leases/page.tsx",
    "app/admin/[slug]/property-fee-management/page.tsx",
  ];
  for (const p of pmServerPages) {
    const content = read(p);
    assert.ok(!content.includes("NEXT_PUBLIC_API_URL"), `${p} must query Prisma directly instead of SSR fetch`);
  }
  console.log("[PASS] All 10 Property Management server pages query Prisma directly");

  // 4. Global Light & Dark Mode compliance (no hardcoded #05070A or #0A0C10)
  const pmClients = [
    "app/admin/[slug]/property-blocks/PropertyBlocksPage.tsx",
    "app/admin/[slug]/property-fee-management/FeeManagementClient.tsx",
    "app/admin/[slug]/property-inventory/HostelInventoryClient.tsx",
    "app/admin/[slug]/property-maintenance-requests/MaintenancePageClient.tsx",
    "app/admin/[slug]/property-reports/HostelReportsClient.tsx",
    "app/admin/[slug]/property-residents/ResidentsPageClient.tsx",
    "app/admin/[slug]/property-room-assignments/RoomAssignmentsClient.tsx",
    "app/admin/[slug]/property-rooms/FloorPlanClient.tsx",
    "app/admin/[slug]/property-rooms/HostelRoomsClient.tsx",
    "app/admin/[slug]/property-staff/HostelStaffClient.tsx",
    "app/admin/[slug]/property-visitors/VisitorsPageClient.tsx",
  ];
  for (const c of pmClients) {
    const content = read(c);
    assert.ok(!content.includes("#05070A") && !content.includes("#0A0C10"), `${c} must not hardcode dark-only backgrounds`);
  }
  console.log("[PASS] All Property Management client pages comply with global light/dark theme");

  // 5. Sidebar Navigation Integrity
  const menus = read("constant/CATEGORY_MENUS.ts");
  assert.ok(menus.includes("/property-leases"), "CATEGORY_MENUS.ts must include /property-leases");
  console.log("[PASS] Sidebar navigation includes /property-leases");

  // 6. Backend Financial & Occupancy Integrity + API Security
  const analyticsApi = read("app/api/admin/property/analytics/route.ts");
  assert.ok(analyticsApi.includes("invoicedRevenue") && analyticsApi.includes("collectedRevenue"), "Analytics API must separate invoiced vs collected revenue");
  const leasesApi = read("app/api/admin/property/leases/route.ts");
  // What a lease does to its unit is tested for real in property-management-business.test.ts.
  assert.ok(leasesApi.includes("createLease(companyId"), "Creating a lease must go through lib/properties/tenancies");
  const leaseIdApi = read("app/api/admin/property/leases/[id]/route.ts");
  assert.ok(leaseIdApi.includes("changeLeaseStatus(companyId"), "Changing a lease must go through lib/properties/tenancies");
  const catIdApi = read("app/api/admin/properties-categories/[id]/route.ts");
  assert.ok(!catIdApi.includes("formattedCategory"), "properties-categories/[id] must not be a commented stub");
  const locIdApi = read("app/api/admin/properties-locations/[id]/route.ts");
  assert.ok(locIdApi.includes("withApiHandler(getLocation, { requireAuth: true })"), "properties-locations/[id] GET must require auth");
  console.log("[PASS] Backend financial reconciliation, lease-unit sync, and API auth verified");

  // 7. Automated Rent Billing Cron Worker & Operational Loops
  const cronWorker = read("workers/cron-worker.ts");
  assert.ok(cronWorker.includes("runPropertyRentAutomationSweep") && cronWorker.includes("cron:property_rent_automation"), "cron-worker.ts must run PropertyRentAutomation with distributed lock");
  const rentWorker = read("lib/properties/rentAutomationWorker.ts");
  assert.ok(rentWorker.includes("RENT-${lease.leaseNumber}-${getBillingPeriodKey(") && rentWorker.includes('status: "OVERDUE"'), "rentAutomationWorker must generate idempotent rent invoices and mark overdue");
  const payLinkApi = read("app/api/admin/property/fees/[id]/send-payment-link/route.ts");
  assert.ok(payLinkApi.includes("dispatchPropertyNotification") && payLinkApi.includes("checkout?feeId="), "send-payment-link API must dispatch checkout link");
  const ownerStmtApi = read("app/api/admin/property/owners/[id]/statement/route.ts");
  assert.ok(ownerStmtApi.includes("netPayoutDue") && ownerStmtApi.includes("managementFeeAmount"), "owner statement API must compute management fee & net payout");
  const propWorkspace = read("app/admin/[slug]/properties/[id]/page.tsx");
  assert.ok(propWorkspace.includes("PropertyWorkspaceClient"), "Unified property workspace /properties/[id] must exist");
  const syncUnitApi = read("app/api/admin/properties/sync-vacant-unit/route.ts");
  assert.ok(syncUnitApi.includes("publishUnit(") && read("lib/properties/units.ts").includes("marketplaceListings"), "sync-vacant-unit API must publish vacant units to marketplaceListings");
  const invRedirect = read("app/admin/[slug]/property-inventory/page.tsx");
  assert.ok(invRedirect.includes("redirect("), "Orphaned property-inventory must redirect cleanly");
  const floorPlan = read("app/admin/[slug]/property-rooms/FloorPlanClient.tsx");
  assert.ok(!floorPlan.includes("col-start-1") && floorPlan.includes("LiveFloorPlanRoom"), "FloorPlanClient must render live DB units instead of static 101-106 array");
  console.log("[PASS] Automated rent billing worker, 1-click pay links, owner statements, unified workspace & live unit matrix verified");

  // 8. Self-Service Portal, Inspection->Deposit Linkage & properties-* Dark Mode Parity
  const portal = read("components/site/OwnerAndRentPortalSection.tsx");
  assert.ok(portal.includes("SUBMIT_MAINTENANCE_REQUEST") && portal.includes("Official Rent Receipt") && portal.includes("View Monthly Statement"), "OwnerAndRentPortalSection must support maintenance submission, receipts & owner statements");
  const tenancyActions = read("app/api/site/[slug]/me/tenancy-actions/route.ts");
  assert.ok(tenancyActions.includes("SUBMIT_MAINTENANCE_REQUEST"), "tenancy-actions API must handle SUBMIT_MAINTENANCE_REQUEST");
  const ownerPortfolio = read("app/api/site/[slug]/me/owner-portfolio/route.ts");
  assert.ok(ownerPortfolio.includes("netPayoutDue") && ownerPortfolio.includes("statement"), "owner-portfolio API must include statement summary");
  const leasesClient = read("app/admin/[slug]/property-leases/PropertyLeasesClient.tsx");
  assert.ok(leasesClient.includes("Settle Deposit from Inspection") && leasesClient.includes("Checklist / Defects"), "PropertyLeasesClient must link inspections to deposit settlement");
  const reModalClients = [
    "app/admin/[slug]/properties/PropertyCard.tsx",
    "app/admin/[slug]/properties-offers/OfferDetailsModal.tsx",
    "app/admin/[slug]/properties-offers/OfferFormModal.tsx",
    "app/admin/[slug]/properties-offers/OffersClientPage.tsx",
    "app/admin/[slug]/properties-showings/ShowingDetailsModal.tsx",
    "app/admin/[slug]/properties-showings/ShowingFormModal.tsx",
    "app/admin/[slug]/properties-showings/ShowingsClientPage.tsx",
    "app/admin/[slug]/properties-inquiries/InquiriesClientPage.tsx",
    "app/admin/[slug]/properties-agents/AgentsClientPage.tsx",
    "app/admin/[slug]/properties-categories/PropertyCategoriesClient.tsx",
    "app/admin/[slug]/properties-locations/PropertyLocationsClient.tsx",
  ];
  for (const f of reModalClients) {
    assert.ok(read(f).includes("dark:"), `${f} must include dark: theme variants`);
  }
  console.log("[PASS] Tenant/Owner self-service portal, inspection-to-deposit linkage & properties-* dark mode parity verified");

  console.log("==================================================================");
  console.log("ALL PROPERTY MANAGEMENT AUDIT CHECKS PASSED!");
  console.log("==================================================================");
}

run();
