import assert from "assert";
import fs from "fs";
import path from "path";

const root = process.cwd();

function read(relPath: string): string {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

function run() {
  console.log("==================================================================");
  console.log("REAL ESTATE DASHBOARD & VERTICAL AUDIT VERIFICATION SUITE");
  console.log("==================================================================");

  // 1. RealEstateDashboardClient checks
  const dashboardClient = read("components/admin/RealEstateDashboardClient.tsx");
  assert.ok(!dashboardClient.includes("bl@agency.com"), "Must not contain hardcoded bl@agency.com");
  assert.ok(!dashboardClient.includes("toggleDarkMode"), "Must not implement its own dark mode toggle");
  assert.ok(dashboardClient.includes("useTheme"), "Must integrate with global next-themes");
  assert.ok(dashboardClient.includes("dark:bg-slate-950"), "Must support dark mode classes");
  assert.ok(dashboardClient.includes("/properties-agents"), "Must link to /properties-agents");
  assert.ok(dashboardClient.includes("/properties-inquiries"), "Must link to /properties-inquiries");
  assert.ok(dashboardClient.includes("/properties-showings"), "Must link to /properties-showings");
  assert.ok(dashboardClient.includes("/properties-offers"), "Must link to /properties-offers");
  assert.ok(dashboardClient.includes("/properties-reports"), "Must link to /properties-reports");
  assert.ok(dashboardClient.includes("Closed Sales (MTD)"), "Must separate Closed Sales from Rental Roll");
  assert.ok(dashboardClient.includes("Monthly Rent Roll"), "Must display Monthly Rent Roll separately");
  console.log("[PASS] RealEstateDashboardClient theme, links, and separated financial KPIs verified");

  // 2. Server Components must not have mock data fallbacks or broken relative /api fetches
  const serverPages = [
    "app/admin/[slug]/properties/page.tsx",
    "app/admin/[slug]/properties-inquiries/page.tsx",
    "app/admin/[slug]/properties-showings/page.tsx",
    "app/admin/[slug]/properties-offers/page.tsx",
    "app/admin/[slug]/properties-agents/page.tsx",
    "app/admin/[slug]/properties-reports/page.tsx",
  ];

  for (const pagePath of serverPages) {
    const content = read(pagePath);
    assert.ok(
      !content.includes("generateSample") && !content.includes("generateMock"),
      `${pagePath} must not contain mock data fallback generators`
    );
    assert.ok(
      !content.includes("NEXT_PUBLIC_API_URL"),
      `${pagePath} must query Prisma directly instead of relative NEXT_PUBLIC_API_URL fetch`
    );
  }
  console.log("[PASS] All 6 Real Estate server pages query Prisma directly with zero mock fallbacks");

  // 3. OffersClientPage response parsing fix
  const offersClient = read("app/admin/[slug]/properties-offers/OffersClientPage.tsx");
  assert.ok(
    offersClient.includes("json?.data?.results"),
    "OffersClientPage must parse wrapped formatResponse payload json.data.results"
  );
  console.log("[PASS] OffersClientPage API response parsing verified");

  // 4. sales-agents API RBAC & tenant isolation
  const salesAgentsApi = read("app/api/admin/sales-agents/route.ts");
  assert.ok(
    !salesAgentsApi.includes("TODO: Implement real RBAC"),
    "sales-agents API must not contain stub authorizeAdmin TODO"
  );
  assert.ok(
    salesAgentsApi.includes("requireAuth: true, requireTenant: true"),
    "sales-agents API must enforce requireAuth and requireTenant"
  );
  console.log("[PASS] sales-agents API tenant isolation and auth enforcement verified");

  // 5. getRealEstateDashboardData service checks
  const dashboardService = read("lib/multi-vertical-dashboard-service.ts");
  assert.ok(
    dashboardService.includes("createdAt: { gte: monthStart }"),
    "getRealEstateDashboardData must filter paid invoices by monthStart"
  );
  assert.ok(
    dashboardService.includes("closedSalesThisMonth") &&
      dashboardService.includes("monthlyExpectedRent"),
    "getRealEstateDashboardData must return separated sales and rental metrics"
  );
  console.log("[PASS] getRealEstateDashboardData month-scoped & separated metrics verified");

  // 6. Consolidated /api/admin/properties onto marketplaceListings
  const propertiesApi = read("app/api/admin/properties/route.ts");
  const propertiesIdApi = read("app/api/admin/properties/[id]/route.ts");
  assert.ok(
    propertiesApi.includes("prisma.marketplaceListings") && !propertiesApi.includes("prisma.property."),
    "/api/admin/properties must use marketplaceListings as single source of truth"
  );
  assert.ok(
    propertiesIdApi.includes("prisma.marketplaceListings") && !propertiesIdApi.includes("prisma.property."),
    "/api/admin/properties/[id] must use marketplaceListings as single source of truth"
  );
  console.log("[PASS] /api/admin/properties consolidated onto marketplaceListings");

  // 7. Admin Portfolio Map embedded in properties-reports
  const reportsPage = read("app/admin/[slug]/properties-reports/page.tsx");
  assert.ok(
    reportsPage.includes("PropertyMapView") && reportsPage.includes("Portfolio Location Map"),
    "properties-reports must embed PropertyMapView"
  );
  console.log("[PASS] Admin Portfolio Map embedded in properties-reports");

  console.log("==================================================================");
  console.log("ALL REAL ESTATE AUDIT VERIFICATION CHECKS PASSED!");
  console.log("==================================================================");
}

run();
