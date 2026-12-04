import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

function run() {
  // 1. Tenant isolation & security checks
  const autoDashApi = read("app/api/admin/dashboard/automotive/[slug]/route.ts");
  assert(
    autoDashApi.includes("resolveAuthorizedCompany(user, rawCompanyIdentifier)"),
    "automotive dashboard API must enforce resolveAuthorizedCompany"
  );

  const adminVehiclesApi = read("app/api/admin/vehicles/route.ts");
  assert(
    adminVehiclesApi.includes("resolveAuthorizedCompany(auth.user, requestedCompanyId)") ||
      (adminVehiclesApi.includes("withApiHandler") && adminVehiclesApi.includes("requireTenant: true")),
    "admin vehicles API must enforce tenant isolation via resolveAuthorizedCompany or withApiHandler"
  );

  const productsPage = read("app/site/[slug]/automotive/products/page.tsx");
  assert(
    productsPage.includes("where: { companyId: baseCompany.id }"),
    "automotive/products must scope productCategory by companyId"
  );
  assert(
    !productsPage.includes("imageUrl: 'p.images[0]?.url '"),
    "automotive/products must not contain hardcoded literal imageUrl string"
  );
  assert(
    !productsPage.includes("where.title ="),
    "automotive/products must not query non-existent where.title field"
  );

  // 2. Storefront FilterBar & Search routing
  for (const layout of ["AutomotiveLayout", "Automotive2Layout"]) {
    const filterBar = read(
      `components/site/layouts/${layout}/body/components/FilterBarSection/index.tsx`
    );
    assert(
      !filterBar.includes("// setFilters({ ...filters, [key]: value });"),
      `${layout} FilterBarSection must not have setFilters commented out`
    );
    assert(
      !filterBar.includes('"item.name"'),
      `${layout} FilterBarSection must not render literal "item.name"`
    );

    const siteBody = read(
      layout === "AutomotiveLayout"
        ? "components/site/layouts/AutomotiveLayout/body/AutomotiveSite.tsx"
        : "components/site/layouts/Automotive2Layout/body/Automotive2Site.tsx"
    );
    assert(
      siteBody.includes("/automotive/listings?"),
      `${layout} search must route to /automotive/listings`
    );
    assert(
      !siteBody.includes("Modern Loft in Downtown"),
      `${layout} must not contain Real Estate tour copy`
    );
  }

  // 3. Multi-vertical dashboard service Prisma field alignment
  const multiVertical = read("lib/multi-vertical-dashboard-service.ts");
  assert(
    !multiVertical.includes("imageUrl: true,\n      },\n    }).catch(() => [])"),
    "getAutomotive2DashboardData must select images instead of non-existent imageUrl"
  );

  // 4. VehicleManagementClient delete persistence
  const vehicleMgmt = read("app/admin/[slug]/vehicles/VehicleManagementClient.tsx");
  assert(
    vehicleMgmt.includes("/admin/my-market-place/delete/"),
    "VehicleManagementClient handleDeleteVehicle must call DELETE API"
  );

  // 5. Automotive menu links Quotations & Service Job Cards
  const menus = read("constant/CATEGORY_MENUS.ts");
  assert(
    menus.includes("/admin/${adminSlug}/quotations"),
    "CATEGORY_MENUS must expose quotations"
  );
  assert(
    menus.includes("/admin/${adminSlug}/job-cards"),
    "CATEGORY_MENUS must expose job-cards"
  );

  // 6. Atomic reservation endpoint & real checkout
  const reserveApi = read("app/api/site/[slug]/automotive/reserve/route.ts");
  assert(
    reserveApi.includes("prisma.marketplaceListings.updateMany") &&
      reserveApi.includes('fulfillmentStatus: "RESERVED"'),
    "automotive/reserve must perform atomic conditional lock"
  );

  const checkoutPage = read("app/site/[slug]/automotive/checkout/page.tsx");
  assert(
    !checkoutPage.includes("const total = 100;"),
    "automotive/checkout must not use hardcoded total = 100"
  );
  assert(
    checkoutPage.includes("/automotive/reserve"),
    "automotive/checkout must submit to /automotive/reserve"
  );

  // 7. Milestone 5-7: Comparison, Customer Portal, Service/Rental Bookings, Margins, Status & Analytics
  const carGrid = read("app/site/[slug]/automotive/listings/ProductCarGrid.tsx");
  assert(
    carGrid.includes("Vehicle Comparison") && carGrid.includes("compareList"),
    "ProductCarGrid must support vehicle comparison"
  );

  const meAuto = read("app/api/site/[slug]/me/automotive/route.ts");
  assert(
    meAuto.includes("serviceBookings") && meAuto.includes("quotations") && meAuto.includes("inquiries"),
    "me/automotive must return buyer inquiries, quotations, and serviceBookings"
  );

  const serviceBookingApi = read("app/api/site/[slug]/automotive/service-booking/route.ts");
  assert(
    serviceBookingApi.includes('vertical: "AUTOMOTIVE_REPAIR"'),
    "service-booking must create AUTOMOTIVE_REPAIR ServiceBooking and ServiceJobCard"
  );

  const rentalBookingApi = read("app/api/site/[slug]/automotive/rental-booking/route.ts");
  assert(
    rentalBookingApi.includes("hasConflict"),
    "rental-booking must check date-range conflicts"
  );

  const marginsApi = read("app/api/admin/automotive/margins/route.ts");
  assert(
    (marginsApi.includes("resolveAuthorizedCompany") ||
      (marginsApi.includes("withApiHandler") && marginsApi.includes("requireTenant: true"))) &&
      marginsApi.includes("grossProfit"),
    "automotive/margins must be tenant-scoped and compute grossProfit"
  );

  const statusApi = read("app/api/admin/automotive/status/route.ts");
  assert(
    (statusApi.includes("resolveAuthorizedCompany") ||
      (statusApi.includes("withApiHandler") && statusApi.includes("requireTenant: true"))) &&
      statusApi.includes("VEHICLE_STATUS_CHANGE"),
    "automotive/status must be tenant-scoped and audit status/handover changes"
  );

  assert(
    !multiVertical.includes('94% OEM & Aftermarket'),
    "multi-vertical-dashboard-service must not hardcode 94% OEM & Aftermarket"
  );

  // 8. Automotive Admin Dashboard & Route Audit invariants
  const autoDashClient = read("components/admin/AutomotiveDashboardClient.tsx");
  assert(
    !autoDashClient.includes('["Feb", "Mar", "Apr", "May", "Jun"]') &&
      !autoDashClient.includes("trend: 2.5") &&
      autoDashClient.includes("dark:bg-slate-950"),
    "AutomotiveDashboardClient must use real trend data and global dark mode"
  );

  const auto2Client = read("components/admin/Automotive2DashboardClient.tsx");
  assert(
    !auto2Client.includes("totalVehiclesListed: 48") && !auto2Client.includes("/vehicle-manage"),
    "Automotive2DashboardClient must not have hardcoded fallback metrics or legacy dummy links"
  );

  const autoStoreClient = read("components/admin/AutomotiveStoreDashboardClient.tsx");
  assert(
    !autoStoreClient.includes("totalCatalogParts: 1420"),
    "AutomotiveStoreDashboardClient must not have hardcoded fallback metrics"
  );

  assert(
    vehicleMgmt.includes("/api/admin/automotive/status".replace("/api", "")) &&
      vehicleMgmt.includes("limit=20") &&
      vehicleMgmt.includes("dark:bg-slate-950"),
    "VehicleManagementClient must support pagination, status transitions, and global dark mode"
  );

  for (const legacy of [
    "app/admin/[slug]/vehicle-manage/page.tsx",
    "app/admin/[slug]/vehicle-requests/page.tsx",
    "app/admin/[slug]/vehicle-clients/page.tsx",
  ]) {
    const content = read(legacy);
    assert(content.includes("redirect("), `${legacy} must redirect to real admin route`);
  }

  for (const themed of [
    "app/admin/[slug]/showings/ShowingsClient.tsx",
    "app/admin/[slug]/inquiries/InquiriesClient.tsx",
    "app/admin/[slug]/offers/OffersClient.tsx",
    "app/admin/[slug]/listings/ListingsClient.tsx",
  ]) {
    const content = read(themed);
    assert(content.includes("dark:bg-slate-950"), `${themed} must support global dark mode`);
  }

  // 9. Phase 2 Deal Desk, Recon, Retention & Pipeline Conversions
  const schema = read("prisma/schema.prisma");
  assert(
    schema.includes("model TradeInAppraisal") && schema.includes("model FinancingApplication"),
    "schema.prisma must define TradeInAppraisal and FinancingApplication models"
  );

  const reconApi = read("app/api/admin/automotive/recon/route.ts");
  assert(
    reconApi.includes("withApiHandler") && reconApi.includes("requireTenant: true") && reconApi.includes("AUTOMOTIVE_REPAIR"),
    "automotive/recon must be tenant-scoped and support ServiceJobCard creation"
  );

  const reminderApi = read("app/api/admin/automotive/service-reminder/route.ts");
  assert(
    reminderApi.includes("withApiHandler") && reminderApi.includes("requireTenant: true") && reminderApi.includes("SERVICE_RETENTION_REMINDER"),
    "automotive/service-reminder must be tenant-scoped and log retention reminders"
  );

  const offersClient = read("app/admin/[slug]/offers/OffersClient.tsx");
  assert(
    offersClient.includes("Vehicle Handover Checklist") && offersClient.includes("Complete Handover & Mark SOLD"),
    "OffersClient must include Deal Desk handover checklist"
  );

  const inquiriesClient = read("app/admin/[slug]/inquiries/InquiriesClient.tsx");
  assert(
    inquiriesClient.includes("/showings?new=1") && inquiriesClient.includes("/offers?new=1"),
    "InquiriesClient must support one-click test drive and offer conversions"
  );

  // 10. Next-Level Enhancements: Trade-Ins, Financing, WhatsApp Reminders & VIN Auto-Fill
  const tradeInApi = read("app/api/admin/automotive/trade-ins/route.ts");
  assert(
    tradeInApi.includes("withApiHandler") && tradeInApi.includes("requireTenant: true") && tradeInApi.includes("tradeInAppraisal"),
    "automotive/trade-ins must be tenant-scoped and use tradeInAppraisal"
  );

  const financingApi = read("app/api/admin/automotive/financing/route.ts");
  assert(
    financingApi.includes("withApiHandler") && financingApi.includes("requireTenant: true") && financingApi.includes("financingApplication"),
    "automotive/financing must be tenant-scoped and use financingApplication"
  );

  const vinApi = read("app/api/admin/automotive/vin-decode/route.ts");
  assert(
    vinApi.includes("withApiHandler") && vinApi.includes("requireTenant: true") && vinApi.includes("vpic.nhtsa.dot.gov"),
    "automotive/vin-decode must be tenant-scoped and support NHTSA vPIC decoding"
  );

  assert(
    offersClient.includes("Trade-In Appraisals") && offersClient.includes("Financing Queue"),
    "OffersClient must expose dedicated Trade-In and Financing Deal Desk tabs"
  );

  assert(
    reminderApi.includes("sendTenantWhatsAppNotification"),
    "automotive/service-reminder must dispatch non-blocking WhatsApp retention notifications"
  );

  const addModal = read("components/AddToProductMarketModal.tsx");
  assert(
    addModal.includes("/api/admin/automotive/vin-decode") && addModal.includes("Auto-Fill Specs"),
    "AddToProductMarketModal must support VIN/Plate auto-fill"
  );

  // 11. Service Retention Cron, Apply-to-Deal, and Salesperson Leaderboard
  const retentionNotifier = read("lib/automotive/serviceRetentionNotifier.ts");
  assert(
    retentionNotifier.includes("scanAndSendDueServiceReminders") && retentionNotifier.includes('status: "COMPLETED"'),
    "serviceRetentionNotifier must mark due reminders COMPLETED idempotently"
  );

  const retentionCronApi = read("app/api/cron/automotive/service-reminders/route.ts");
  assert(
    retentionCronApi.includes("scanAndSendDueServiceReminders") && retentionCronApi.includes("CRON_SECRET"),
    "cron/automotive/service-reminders must be protected by CRON_SECRET and invoke notifier"
  );

  const cronWorker = read("workers/cron-worker.ts");
  assert(
    cronWorker.includes("cron:automotive_service_reminders") && cronWorker.includes("scanAndSendDueServiceReminders"),
    "cron-worker must run daily automotive service reminder sweep under distributed lock"
  );

  assert(
    offersClient.includes("Apply to Deal"),
    "OffersClient must support Apply to Deal on approved trade-ins and financing"
  );

  const leaderboardApi = read("app/api/admin/automotive/leaderboard/route.ts");
  assert(
    leaderboardApi.includes("withApiHandler") && leaderboardApi.includes("requireTenant: true") && leaderboardApi.includes("conversionRate"),
    "automotive/leaderboard must be tenant-scoped and compute conversionRate"
  );

  const agentsClient = read("app/admin/[slug]/sales-agents/AgentsClient.tsx");
  assert(
    agentsClient.includes("Salesperson Conversion Leaderboard") && agentsClient.includes("/api/admin/automotive/leaderboard"),
    "AgentsClient must display Salesperson Conversion Leaderboard"
  );

  // 12. Auto-Apply Trade-In, Consumer History, and Spec Sheet PDF
  assert(
    offersClient.includes("pendingTradeInId") && offersClient.includes("status: 'APPLIED'"),
    "OffersClient must auto-mark applied trade-ins as APPLIED on deal save"
  );

  const consumerHistoryApi = read("app/api/admin/automotive/consumer-history/route.ts");
  assert(
    consumerHistoryApi.includes("withApiHandler") && consumerHistoryApi.includes("requireTenant: true"),
    "automotive/consumer-history must be tenant-scoped"
  );

  const consumersPage = read("app/admin/[slug]/consumers/ConsumersClientPage.tsx");
  assert(
    consumersPage.includes("/api/admin/automotive/consumer-history") && consumersPage.includes("Vehicle &amp; Service History"),
    "ConsumersClientPage must surface Buyer Vehicle & Service History"
  );

  assert(
    vehicleMgmt.includes("Dealership Window Sticker") && vehicleMgmt.includes("Print / Save PDF"),
    "VehicleManagementClient must support Branded Window Sticker / Spec Sheet PDF"
  );

  console.log("✅ All automotive system audit & repair checks passed.");
}

run();
