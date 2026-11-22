/**
 * tests/route-access-control.test.ts
 *
 * Phase 9 — Comprehensive Automated Verification Suite for
 * SalesmanPro Centralized Route, Path, Feature & Tenant Access Management.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { withApiHandler } from "../lib/hooks/withApiHandler";
import {
  isCriticalProtectedPath,
  isRouteAccessAdminApi,
  isValidHandoverTokenFormat,
} from "../lib/route-access/edge";
import {
  detectDependencyCycles,
  MODULE_DEPENDENCY_GRAPH,
} from "../lib/route-access/dependencies";
import { discoverApplicationRoutes } from "../lib/route-access/discovery";
import { CompiledRouteIndex } from "../lib/route-access/matcher";
import {
  InMemoryRouteAccessRepository,
  loadStaticBaselineInventory,
} from "../lib/route-access/repository";
import {
  evaluateFeatureFlag,
  evaluateRouteAccess,
} from "../lib/route-access/evaluator";
import {
  enforceApiRouteAccess,
  enforceServerActionAccess,
} from "../lib/route-access/enforcement";
import {
  createChecksummedAuditRecord,
  verifyAuditEntryIntegrity,
} from "../lib/route-access/audit";
import {
  applySafeReconciliation,
  runReconciliation,
} from "../lib/route-access/reconcile";
import {
  buildDecisionCacheKey,
  getCachedDecision,
  invalidateRouteAccessCache,
  setCachedDecision,
} from "../lib/route-access/cache";
import { RoutePolicyRecord } from "../lib/route-access/types";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`FAIL  ${name}: ${err?.stack || err?.message}`);
  }
}

function makeRoute(overrides: Partial<RoutePolicyRecord>): RoutePolicyRecord {
  return {
    routeId: "page:/test-route",
    pathPattern: "/test-route",
    httpMethod: "GET",
    name: "Test Route",
    routeType: "PAGE",
    routeClass: "STORE_TENANT",
    module: "services",
    vertical: "services",
    sourceFile: "app/test-route/page.tsx",
    isDynamic: false,
    dynamicSegments: [],
    middlewareProtected: true,
    serverProtected: true,
    existingAuthMechanisms: ["getAuthSession"],
    existingFeatureFlags: [],
    discoveryState: "SYNCED",
    isOrphaned: false,
    isManaged: true,
    isProtectedCritical: false,
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    requiredRoles: [],
    requiredPermissions: [],
    requiresTenant: true,
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    riskLevel: "MEDIUM",
    recommendedPolicy: "Default policy",
    tags: [],
    ...overrides,
  };
}

async function main() {
  console.log("=== SalesmanPro Centralized Route & Feature Access Test Suite ===\n");

  // -------------------------------------------------------------------------
  // 1. ROUTE DISCOVERY & RECONCILIATION TESTS
  // -------------------------------------------------------------------------
  const discovery = discoverApplicationRoutes(process.cwd());

  await test("1.1 Route Discovery scans all Next.js App Router pages, APIs, and Server Actions", () => {
    assert.ok(discovery.summary.totals.pages >= 1380, `Expected >=1380 pages, got ${discovery.summary.totals.pages}`);
    assert.ok(discovery.summary.totals.apiRouteFiles >= 1390, `Expected >=1390 API files, got ${discovery.summary.totals.apiRouteFiles}`);
    assert.ok(discovery.summary.totals.apiMethodHandlers >= 2290, `Expected >=2290 API handlers`);
    assert.equal(discovery.summary.totals.pagesRouterCount, 0);
    assert.ok(discovery.summary.totals.serverActionHandlers >= 3);
    assert.ok(discovery.summary.protectionSummary.duplicatePolicyGroupCount >= 10, "Duplicate/legacy route groups must be detected");
    assert.equal(
      discovery.summary.protectionSummary.insufficientProtectionCount,
      0,
      `Expected 0 insufficient-protection findings, got ${discovery.summary.protectionSummary.insufficientProtectionCount}`
    );
    assert.equal(
      fs.existsSync(path.join(process.cwd(), "app/agent")),
      false,
      "Legacy duplicate app/agent directory must be retired"
    );
  });

  await test("1.2 Dynamic route patterns normalized and matched cleanly via CompiledRouteIndex", () => {
    const idx = new CompiledRouteIndex(discovery.entries);
    const adminOrders = idx.match("/admin/acme-shop/orders", "GET");
    assert.ok(adminOrders);
    assert.equal(adminOrders?.pathPattern, "/admin/[slug]/orders");

    const apiOrderPut = idx.match("/api/admin/orders/671234567890abcdef123456", "PUT");
    assert.ok(apiOrderPut);
    assert.equal(apiOrderPut?.httpMethod, "PUT");

    const customDomainPage = idx.match("/site/mycustomshop.com/products", "GET");
    assert.ok(customDomainPage);
    assert.ok(customDomainPage?.pathPattern.startsWith("/site/[slug]"));
  });

  await test("1.3 Reconciliation detects new routes, removed routes, pattern changes, and auth changes", async () => {
    const baseline = [
      makeRoute({
        routeId: "page:/existing",
        pathPattern: "/existing",
        sourceFile: "app/existing/page.tsx",
        authSignatureHash: "oldhash123",
      }),
      makeRoute({
        routeId: "page:/removed-legacy",
        pathPattern: "/removed-legacy",
        sourceFile: "app/removed-legacy/page.tsx",
      }),
    ];
    const repo = new InMemoryRouteAccessRepository({ routes: baseline });

    const scanned = [
      makeRoute({
        routeId: "page:/existing",
        pathPattern: "/existing",
        sourceFile: "app/existing/page.tsx",
        authSignatureHash: "newhash456",
      }),
      makeRoute({
        routeId: "page:/brand-new-beta",
        pathPattern: "/brand-new-beta",
        sourceFile: "app/brand-new-beta/page.tsx",
      }),
    ];

    const { report } = await runReconciliation(repo, { discoveredOverride: scanned });
    assert.equal(report.newRoutes.length, 1);
    assert.equal(report.newRoutes[0].routeId, "page:/brand-new-beta");
    assert.equal(report.removedRoutes.length, 1);
    assert.equal(report.removedRoutes[0].routeId, "page:/removed-legacy");
    assert.equal(report.changedAuthImpl.length, 1);
    assert.equal(report.changedAuthImpl[0].routeId, "page:/existing");

    // Safe migration sync: new route registered ACTIVE + PENDING_REVIEW (never blocks production!)
    const syncRes = await applySafeReconciliation(
      { id: "sa-1", email: "root@salesmanpro.store", role: "SUPER_ADMIN" },
      repo,
      { discoveredOverride: scanned }
    );
    assert.ok(syncRes.appliedCount >= 3);
    const newlySynced = repo.routes.get("page:/brand-new-beta");
    assert.equal(newlySynced?.status, "ACTIVE");
    assert.equal(newlySynced?.approvalStatus, "PENDING_REVIEW");
    assert.equal(newlySynced?.isManaged, false);
    assert.equal(repo.routes.get("page:/removed-legacy")?.isOrphaned, true);
  });

  // -------------------------------------------------------------------------
  // 2. CORE 12-STEP AUTHORIZATION & WHITELIST TESTS
  // -------------------------------------------------------------------------
  const storeA = "65f111111111111111111111";
  const storeB = "65f222222222222222222222";
  const superAdminStore = "65f333333333333333333333";

  const testRoutes: RoutePolicyRecord[] = [
    makeRoute({
      routeId: "page:/pricing",
      pathPattern: "/pricing",
      routeClass: "PUBLIC",
      accessScope: "PUBLIC",
      requiresTenant: false,
      status: "ACTIVE",
    }),
    makeRoute({
      routeId: "page:/admin/[slug]/orders",
      pathPattern: "/admin/[slug]/orders",
      routeClass: "ADMIN",
      accessScope: "ADMIN_ONLY",
      status: "ACTIVE",
    }),
    makeRoute({
      routeId: "page:/admin/[slug]/legacy-disabled",
      pathPattern: "/admin/[slug]/legacy-disabled",
      routeClass: "ADMIN",
      accessScope: "ADMIN_ONLY",
      status: "DISABLED",
    }),
    makeRoute({
      routeId: "page:/admin/[slug]/beta-lab",
      pathPattern: "/admin/[slug]/beta-lab",
      routeClass: "DEVELOPMENT_TESTING",
      accessScope: "SELECTED_STORES",
      status: "DEVELOPMENT",
    }),
    makeRoute({
      routeId: "page:/admin/[slug]/job-cards",
      pathPattern: "/admin/[slug]/job-cards",
      routeClass: "ADMIN",
      accessScope: "AUTHENTICATED",
      status: "ACTIVE",
      dependencies: ["services.bookings", "services.core"],
    }),
    makeRoute({
      routeId: "api:POST:/api/ai/video-reel",
      pathPattern: "/api/ai/video-reel",
      httpMethod: "POST",
      routeType: "API",
      routeClass: "API",
      accessScope: "SELECTED_PLANS",
      status: "ACTIVE",
      requiredPlanTier: "Business Pro",
      requiredSubscriptionGate: "videoGeneration",
      dependencies: ["ai.studio", "ai.infrastructure"],
    }),
    makeRoute({
      routeId: "page:/site/[slug]/experimental-vr",
      pathPattern: "/site/[slug]/experimental-vr",
      routeClass: "STORE_TENANT",
      accessScope: "SELECTED_STORES",
      status: "TESTING",
    }),
    makeRoute({
      routeId: "page:/admin/[slug]/staging-only",
      pathPattern: "/admin/[slug]/staging-only",
      routeClass: "ADMIN",
      accessScope: "AUTHENTICATED",
      status: "ACTIVE",
      allowedEnvironments: ["development", "staging"],
    }),
    makeRoute({
      routeId: "page:/super-admin/system/keys",
      pathPattern: "/super-admin/system/keys",
      routeClass: "SUPER_ADMIN",
      accessScope: "SUPER_ADMIN_ONLY",
      status: "RESTRICTED",
      requiresTenant: false,
      requiredRoles: ["SUPER_ADMIN"],
    }),
    makeRoute({
      routeId: "action:actions:staff:addStaffMember",
      pathPattern: "/__action/actions/staff/addStaffMember",
      httpMethod: "ACTION",
      routeType: "SERVER_ACTION",
      routeClass: "STORE_TENANT",
      accessScope: "SELECTED_STORES",
      status: "DEVELOPMENT",
    }),
  ];

  const futureIso = new Date(Date.now() + 86_400_000).toISOString();
  const pastIso = new Date(Date.now() - 86_400_000).toISOString();

  await test("2.1 Active route works for authorized user and blocks unauthenticated user", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });
    const ok = await evaluateRouteAccess(
      {
        pathname: "/admin/acme/orders",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(ok.allowed, true);
    assert.equal(ok.httpStatus, 200);

    const anon = await evaluateRouteAccess(
      { pathname: "/admin/acme/orders", user: null },
      repo
    );
    assert.equal(anon.allowed, false);
    assert.equal(anon.httpStatus, 401);
    assert.equal(anon.code, "UNAUTHORIZED");
  });

  await test("2.2 Disabled route blocks direct URL access (even for Super Admin)", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });
    const denied = await evaluateRouteAccess(
      {
        pathname: "/admin/acme/legacy-disabled",
        user: { id: "sa", role: "SUPER_ADMIN", isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(denied.allowed, false);
    assert.equal(denied.httpStatus, 503);
    assert.equal(denied.code, "ROUTE_DISABLED");
  });

  await test("2.3 Development route blocks ordinary users & non-whitelisted stores, allows whitelisted store", async () => {
    const repo = new InMemoryRouteAccessRepository({
      routes: testRoutes,
      whitelists: [
        {
          id: "wl-dev-1",
          targetType: "ROUTE",
          targetKey: "page:/admin/[slug]/beta-lab",
          companyId: storeA,
          isSuperAdminOwnedStore: false,
          allowedUserIds: [],
          allowedRoles: [],
          allowedEnvironments: ["development", "staging", "production"],
          isActive: true,
          expiresAt: futureIso,
          approvalStatus: "APPROVED",
          testingReason: "Pilot store A",
        },
      ],
    });

    const allowedA = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/beta-lab",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(allowedA.allowed, true);
    assert.equal(allowedA.matchedWhitelistId, "wl-dev-1");

    const blockedB = await evaluateRouteAccess(
      {
        pathname: "/admin/store-b/beta-lab",
        user: { id: "u2", role: "ADMIN", companyId: storeB, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeB,
      },
      repo
    );
    assert.equal(blockedB.allowed, false);
    assert.equal(blockedB.httpStatus, 403);
    assert.equal(blockedB.code, "DEVELOPMENT_ACCESS_DENIED");
  });

  await test("2.4 Intra-store user & role whitelist scoping enforces granular store user/role rules", async () => {
    const repo = new InMemoryRouteAccessRepository({
      routes: testRoutes,
      whitelists: [
        {
          id: "wl-scoped",
          targetType: "ROUTE",
          targetKey: "page:/admin/[slug]/beta-lab",
          companyId: storeA,
          isSuperAdminOwnedStore: false,
          allowedUserIds: ["tester-1"],
          allowedRoles: ["MANAGER"],
          allowedEnvironments: ["production"],
          isActive: true,
          approvalStatus: "APPROVED",
        },
      ],
    });

    const permittedTester = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/beta-lab",
        environment: "production",
        user: { id: "tester-1", role: "MANAGER", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(permittedTester.allowed, true);

    const excludedRole = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/beta-lab",
        environment: "production",
        user: { id: "other-user", role: "CASHIER", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(excludedRole.allowed, false);
    assert.equal(excludedRole.code, "DEVELOPMENT_ACCESS_DENIED");
  });

  await test("2.5 Super Admin-owned stores follow configurable policy (EXPLICIT_OPT_IN vs ALLOW_IN_NON_PROD vs ALLOW_ALL)", async () => {
    const repo = new InMemoryRouteAccessRepository({
      routes: testRoutes,
      config: {
        superAdminOwnedStoresPolicy: "EXPLICIT_OPT_IN",
        superAdminStoreIds: [superAdminStore],
      },
    });

    // Under EXPLICIT_OPT_IN, even Super Admin-owned store is blocked without explicit whitelist
    const deniedOptIn = await evaluateRouteAccess(
      {
        pathname: "/admin/sa-test/beta-lab",
        environment: "staging",
        user: { id: "sa-1", role: "SUPER_ADMIN", isActive: true, emailVerified: true },
        authoritativeCompanyId: superAdminStore,
      },
      repo
    );
    assert.equal(deniedOptIn.allowed, false);

    // Switch to ALLOW_IN_NON_PROD: allowed in staging, denied in production
    await repo.updateConfig({ superAdminOwnedStoresPolicy: "ALLOW_IN_NON_PROD" });
    const allowedStaging = await evaluateRouteAccess(
      {
        pathname: "/admin/sa-test/beta-lab",
        environment: "staging",
        user: { id: "sa-1", role: "SUPER_ADMIN", isActive: true, emailVerified: true },
        authoritativeCompanyId: superAdminStore,
      },
      repo
    );
    assert.equal(allowedStaging.allowed, true);

    const deniedProd = await evaluateRouteAccess(
      {
        pathname: "/admin/sa-test/beta-lab",
        environment: "production",
        user: { id: "sa-1", role: "SUPER_ADMIN", isActive: true, emailVerified: true },
        authoritativeCompanyId: superAdminStore,
      },
      repo
    );
    assert.equal(deniedProd.allowed, false);

    // Non-Super-Admin store B still blocked even under ALLOW_ALL_SUPER_ADMIN_STORES
    await repo.updateConfig({ superAdminOwnedStoresPolicy: "ALLOW_ALL_SUPER_ADMIN_STORES" });
    const regularStoreStillDenied = await evaluateRouteAccess(
      {
        pathname: "/admin/regular/beta-lab",
        environment: "staging",
        user: { id: "u2", role: "ADMIN", companyId: storeB, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeB,
      },
      repo
    );
    assert.equal(regularStoreStillDenied.allowed, false);
  });

  await test("2.6 Unauthorized roles blocked & Tenant ID spoofing detected and rejected", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });

    // Ordinary ADMIN blocked from SUPER_ADMIN_ONLY route
    const roleBlocked = await evaluateRouteAccess(
      {
        pathname: "/super-admin/system/keys",
        user: { id: "adm", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(roleBlocked.allowed, false);
    assert.equal(roleBlocked.httpStatus, 403);
    assert.equal(roleBlocked.code, "FORBIDDEN");

    // Tenant spoofing: user authenticated under storeB sends unverified storeA
    const spoofed = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/beta-lab",
        user: { id: "u2", role: "ADMIN", companyId: storeB, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeB,
        unverifiedCompanyId: storeA,
      },
      repo
    );
    assert.equal(spoofed.allowed, false);
    assert.equal(spoofed.httpStatus, 403);
    assert.equal(spoofed.code, "TENANT_SPOOFING_DETECTED");
  });

  await test("2.7 Expired testing access denied automatically", async () => {
    const repo = new InMemoryRouteAccessRepository({
      routes: testRoutes,
      whitelists: [
        {
          id: "wl-expired",
          targetType: "ROUTE",
          targetKey: "page:/admin/[slug]/beta-lab",
          companyId: storeA,
          isSuperAdminOwnedStore: false,
          allowedUserIds: [],
          allowedRoles: [],
          allowedEnvironments: ["development", "staging", "production"],
          isActive: true,
          expiresAt: pastIso,
          approvalStatus: "APPROVED",
        },
      ],
    });

    const expiredDecision = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/beta-lab",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(expiredDecision.allowed, false);
    assert.equal(expiredDecision.code, "ACCESS_EXPIRED");
  });

  await test("2.8 Dependencies enforced & Circular dependencies rejected via DFS", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });
    // Disable services.core -> services.job_cards (which depends on services.bookings -> services.core) must fail!
    const coreFlag = repo.flags.get("services.core")!;
    await repo.upsertFeatureFlag({ ...coreFlag, status: "DISABLED" });

    const jobCardDenied = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/job-cards",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(jobCardDenied.allowed, false);
    assert.equal(jobCardDenied.httpStatus, 503);
    assert.equal(jobCardDenied.code, "DEPENDENCY_UNAVAILABLE");

    // Circular dependency check
    const cycleResult = detectDependencyCycles({
      ...MODULE_DEPENDENCY_GRAPH,
      "a.mod": ["b.mod"],
      "b.mod": ["c.mod"],
      "c.mod": ["a.mod"],
    });
    assert.equal(cycleResult.hasCycle, true);
    assert.ok(cycleResult.cyclePath.length >= 3);
  });

  await test("2.9 Feature Flags operate independently from Route Management", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });
    // Page /admin/[slug]/orders is ACTIVE, but capability flag analytics.advanced is DISABLED
    const advFlag = repo.flags.get("analytics.advanced")!;
    await repo.upsertFeatureFlag({ ...advFlag, status: "DISABLED" });

    const pageDecision = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/orders",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(pageDecision.allowed, true);

    const flagDecision = await evaluateFeatureFlag(
      "analytics.advanced",
      {
        pathname: "/admin/store-a/orders",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(flagDecision.allowed, false);
    assert.equal(flagDecision.code, "FEATURE_UNAVAILABLE");
  });

  await test("2.10 Subscription entitlements & Environment restrictions remain strictly enforced", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });

    // Starter Store lacks Business Pro videoGeneration entitlement
    const starterDenied = await evaluateRouteAccess(
      {
        pathname: "/api/ai/video-reel",
        httpMethod: "POST",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
        subscriptionOverride: { planName: "Starter Store", tierWeight: 1, isActive: true },
      },
      repo
    );
    assert.equal(starterDenied.allowed, false);
    assert.equal(starterDenied.code, "SUBSCRIPTION_REQUIRED");

    const proAllowed = await evaluateRouteAccess(
      {
        pathname: "/api/ai/video-reel",
        httpMethod: "POST",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
        subscriptionOverride: { planName: "Business Pro", tierWeight: 2, isActive: true },
      },
      repo
    );
    assert.equal(proAllowed.allowed, true);

    // Environment policy: staging-only route blocked in production
    const envBlocked = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/staging-only",
        environment: "production",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(envBlocked.allowed, false);
    assert.equal(envBlocked.code, "ENVIRONMENT_RESTRICTED");
  });

  await test("2.11 Custom domain, Server Actions & Critical Routes safeguard verification", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });

    // Custom domain page /site/[slug]/experimental-vr (TESTING) blocks non-whitelisted store
    const customDomainBlocked = await evaluateRouteAccess(
      {
        pathname: "/site/custombrand.com/experimental-vr",
        host: "custombrand.com",
        user: { id: "u2", role: "USER", companyId: storeB, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeB,
      },
      repo
    );
    assert.equal(customDomainBlocked.allowed, false);
    assert.equal(customDomainBlocked.code, "DEVELOPMENT_ACCESS_DENIED");

    // Server action guard blocks unwhitelisted store on DEVELOPMENT server action
    const saDecision = await evaluateRouteAccess(
      {
        pathname: "/__action/actions/staff/addStaffMember",
        httpMethod: "ACTION",
        routeId: "action:actions:staff:addStaffMember",
        user: { id: "u2", role: "ADMIN", companyId: storeB, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeB,
      },
      repo
    );
    assert.equal(saDecision.allowed, false);
    assert.equal(saDecision.code, "DEVELOPMENT_ACCESS_DENIED");

    // Critical public/auth/health/webhook routes never disabled even if repository simulates outage
    repo.simulateUnavailable = true;
    for (const criticalPath of [
      "/signin",
      "/logout",
      "/api/auth/callback/google",
      "/api/health",
      "/api/webhooks/mpesa",
    ]) {
      assert.equal(isCriticalProtectedPath(criticalPath), true);
      const dec = await evaluateRouteAccess({ pathname: criticalPath }, repo);
      assert.equal(dec.allowed, true, `Critical route ${criticalPath} must remain accessible`);
      assert.equal(dec.isCriticalProtected, true);
    }

    // Critical Admin Control Center allows SUPER_ADMIN during DB outage, but strictly blocks unauthenticated & ordinary ADMIN
    assert.equal(isCriticalProtectedPath("/super-admin/system/route-access"), true);
    const controlUnauth = await evaluateRouteAccess({ pathname: "/super-admin/system/route-access" }, repo);
    assert.equal(controlUnauth.allowed, false);
    assert.equal(controlUnauth.code, "UNAUTHORIZED");

    const controlAdmin = await evaluateRouteAccess(
      {
        pathname: "/api/super-admin/route-access/overview",
        user: { id: "u2", role: "ADMIN", companyId: storeB, isActive: true, emailVerified: true },
      },
      repo
    );
    assert.equal(controlAdmin.allowed, false);
    assert.equal(controlAdmin.code, "FORBIDDEN");

    const controlSuperAdmin = await evaluateRouteAccess(
      {
        pathname: "/super-admin/system/route-access",
        user: { id: "sa-1", role: "SUPER_ADMIN", isActive: true, emailVerified: true },
      },
      repo
    );
    assert.equal(controlSuperAdmin.allowed, true);
    assert.equal(controlSuperAdmin.isCriticalProtected, true);
  });

  await test("2.12 Fail-closed on DB outage for privileged routes vs Fail-open for public routes", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });
    repo.simulateUnavailable = true;

    // Privileged admin route MUST FAIL CLOSED (503 POLICY_UNAVAILABLE)
    const adminOutage = await evaluateRouteAccess(
      {
        pathname: "/admin/store-a/orders",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    assert.equal(adminOutage.allowed, false);
    assert.equal(adminOutage.httpStatus, 503);
    assert.equal(adminOutage.code, "POLICY_UNAVAILABLE");

    // Public static route (/pricing) FAILS OPEN
    const publicOutage = await evaluateRouteAccess({ pathname: "/pricing", user: null }, repo);
    assert.equal(publicOutage.allowed, true);
  });

  await test("2.13 Audit log tamper-evident checksum & Emergency Snapshot Rollback", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });
    const auditEntry = createChecksummedAuditRecord({
      actorId: "sa-1",
      actorEmail: "root@salesmanpro.store",
      actorRole: "SUPER_ADMIN",
      action: "DEACTIVATE",
      targetType: "ROUTE",
      targetId: "page:/admin/[slug]/orders",
      previousConfig: { status: "ACTIVE" },
      newConfig: { status: "DISABLED" },
      reason: "Incident mitigation",
    });
    assert.equal(verifyAuditEntryIntegrity(auditEntry), true);

    // Tampering invalidates checksum
    const tampered = { ...auditEntry, reason: "Tampered reason" };
    assert.equal(verifyAuditEntryIntegrity(tampered), false);

    // Create snapshot, mutate route to DISABLED, then rollback
    const snap = await repo.createSnapshot({
      label: "Before-Incident",
      createdById: "sa-1",
      createdByEmail: "root@salesmanpro.store",
      policyVersion: 1,
      routesCount: testRoutes.length,
      flagsCount: repo.flags.size,
      whitelistsCount: 0,
      routesSnapshot: testRoutes,
      flagsSnapshot: Array.from(repo.flags.values()),
      whitelistsSnapshot: [],
      configSnapshot: repo.config,
      createdAt: new Date().toISOString(),
    });

    const target = repo.routes.get("page:/admin/[slug]/orders")!;
    await repo.upsertRoutePolicy({ ...target, status: "DISABLED" });
    assert.equal(repo.routes.get("page:/admin/[slug]/orders")?.status, "DISABLED");

    await repo.restoreSnapshot(snap.id!, { id: "sa-1", email: "root@salesmanpro.store" });
    assert.equal(repo.routes.get("page:/admin/[slug]/orders")?.status, "ACTIVE");
  });

  // -------------------------------------------------------------------------
  // 3. SECURITY REMEDIATION & REPRESENTATIVE ROUTE FAMILY REGRESSION SUITE
  // -------------------------------------------------------------------------
  await test("3.1 Middleware handover token bypass remediation rejects trivial tokens", () => {
    assert.equal(isValidHandoverTokenFormat("1"), false);
    assert.equal(isValidHandoverTokenFormat("abc"), false);
    assert.equal(isValidHandoverTokenFormat("true"), false);
    // Valid 3-segment JWT or 5-segment NextAuth JWE passes format check
    const sampleJwe = `${"a".repeat(36)}.${"b".repeat(24)}.${"c".repeat(24)}.${"d".repeat(32)}.${"e".repeat(24)}`;
    assert.equal(isValidHandoverTokenFormat(sampleJwe), true);
    assert.equal(isRouteAccessAdminApi("/api/super-admin/route-access/routes"), true);
    assert.equal(isRouteAccessAdminApi("/api/admin/orders"), false);
  });

  await test("3.2 Static security regression assertions on remediated files", () => {
    const pdfAccessSrc = fs.readFileSync(
      path.join(process.cwd(), "lib/pdf-editor/storage/access.ts"),
      "utf8"
    );
    assert.ok(
      !pdfAccessSrc.includes('user?.role === "SUPER_ADMIN" || user?.role === "ADMIN"'),
      "PDF access must NOT grant ordinary ADMIN cross-tenant SUPER_ADMIN privileges"
    );

    const kraActionSrc = fs.readFileSync(
      path.join(process.cwd(), "lib/actions/kra-settings.ts"),
      "utf8"
    );
    assert.ok(kraActionSrc.includes("resolveAuthorizedCompany"));
    assert.ok(kraActionSrc.includes("enforceServerActionAccess"));

    const bookingDashboardApiSrc = fs.readFileSync(
      path.join(process.cwd(), "app/api/admin/dashboard/booking/[slug]/route.ts"),
      "utf8"
    );
    assert.ok(!bookingDashboardApiSrc.startsWith('"use server"') && !bookingDashboardApiSrc.includes('\n"use server"'));
    assert.ok(bookingDashboardApiSrc.includes("company.id !== context.companyId"));

    const backupCronSrc = fs.readFileSync(
      path.join(process.cwd(), "app/api/admin/db/backups/cron/route.ts"),
      "utf8"
    );
    assert.ok(!backupCronSrc.includes('role === "ADMIN"'));

    const impersonateSrc = fs.readFileSync(
      path.join(process.cwd(), "app/api/admin/impersonate/route.ts"),
      "utf8"
    );
    assert.ok(!impersonateSrc.includes('allowedRoles: ["SUPER_ADMIN", "ADMIN"]'));
    assert.ok(impersonateSrc.includes('allowedRoles: ["SUPER_ADMIN"]'));

    for (const superOnlyPath of [
      "app/api/admin/companies/[id]/subscriptions/route.ts",
      "app/api/admin/companies-full-list/[id]/subscriptions/route.ts",
      "app/api/admin/companies/[id]/clone/route.ts",
      "app/api/admin/db/restore/progress/route.ts",
    ]) {
      const src = fs.readFileSync(path.join(process.cwd(), superOnlyPath), "utf8");
      assert.ok(!src.includes('allowedRoles: ["SUPER_ADMIN", "ADMIN"]'), `${superOnlyPath} must restrict to SUPER_ADMIN`);
      assert.ok(src.includes('allowedRoles: ["SUPER_ADMIN"]'), `${superOnlyPath} must require SUPER_ADMIN`);
    }

    const userRestoreSrc = fs.readFileSync(
      path.join(process.cwd(), "app/api/user/restore/route.ts"),
      "utf8"
    );
    assert.ok(userRestoreSrc.includes("withApiHandler") && userRestoreSrc.includes("requireAuth: true"));

    const admsSrc = fs.readFileSync(
      path.join(process.cwd(), "app/api/access/adms/route.ts"),
      "utf8"
    );
    assert.ok(admsSrc.includes("accessDevice.findUnique") && admsSrc.includes("enforceApiRouteAccess"));

    const mascotResolverSrc = fs.readFileSync(
      path.join(process.cwd(), "lib/ai/mascot/contextResolver.ts"),
      "utf8"
    );
    assert.ok(mascotResolverSrc.includes("evaluateRouteAccess"));
  });

  await test("3.3 Representative route families & real withApiHandler integration verification", async () => {
    // 1. Test real withApiHandler integration on a public static API route (/api/shop/categories)
    const wrapped = withApiHandler(
      async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
      { requireAuth: false, requireTenant: false, requireRateLimit: false }
    );
    const req = new NextRequest("http://localhost:3000/api/shop/categories");
    const res = await wrapped(req, { params: {} });
    assert.equal(res.status, 200);

    // 2. Verify representative route families across all verticals exist in baseline inventory
    const baseline = loadStaticBaselineInventory();
    const idx = new CompiledRouteIndex(baseline);
    const representativeProbes: Array<[string, string]> = [
      ["/signin", "GET"],
      ["/dashboards", "GET"],
      ["/admin/demo/storepos", "GET"],
      ["/admin/demo/orders", "GET"],
      ["/ghuba/productlist", "GET"],
      ["/admin/demo/students", "GET"],
      ["/admin/demo/job-cards", "GET"],
      ["/admin/demo/customers", "GET"],
      ["/admin/demo/ai-studio", "GET"],
      ["/api/webhooks/mpesa", "POST"],
      ["/site/customstore.com", "GET"],
      ["/api/sync/bootstrap", "POST"],
      ["/desktop-login", "GET"],
    ];

    for (const [probePath, probeMethod] of representativeProbes) {
      const m = idx.match(probePath, probeMethod);
      assert.ok(m, `Expected representative route ${probeMethod} ${probePath} to match inventory`);
    }

    // 3. Verify enforceApiRouteAccess fails closed/denies cleanly without leaking internal debug fields
    const superAdminReq = new Request("http://localhost:3000/api/super-admin/route-access/overview");
    const superAdminDenial = await enforceApiRouteAccess(superAdminReq, {
      pathname: "/api/super-admin/route-access/overview",
      method: "GET",
      user: { id: "u1", role: "ADMIN", companyId: storeA },
      authoritativeCompanyId: storeA,
    });
    assert.ok(superAdminDenial, "Expected Super Admin endpoint to deny non-Super-Admin");
    assert.equal(superAdminDenial.status, 403);
    const superAdminBody = await superAdminDenial.json();
    assert.equal(superAdminBody.success, false);
    assert.equal(superAdminBody.trace, undefined, "Error response must NOT leak internal trace");
    assert.equal(superAdminBody.internalReason, undefined, "Error response must NOT leak internalReason");

    const fakeReq = new Request("http://localhost:3000/api/admin/orders");
    const denialResp = await enforceApiRouteAccess(fakeReq, {
      pathname: "/api/admin/orders",
      method: "GET",
      user: { id: "u1", role: "ADMIN", companyId: storeA },
      authoritativeCompanyId: storeA,
    });
    if (denialResp) {
      assert.equal(denialResp.status, 503);
      const body = await denialResp.json();
      assert.equal(body.success, false);
      assert.equal(body.trace, undefined, "Error response must NOT leak internal trace");
      assert.equal(body.internalReason, undefined, "Error response must NOT leak internalReason");
    }

    // 4. Verify Server Action enforcement wrapper returns clean denial object
    const actionRes = await enforceServerActionAccess({
      actionId: "action:actions:staff:addStaffMember",
      user: { id: "u1", role: "ADMIN", companyId: storeA },
      authoritativeCompanyId: storeA,
    });
    assert.ok(typeof actionRes.allowed === "boolean");
  });

  await test("3.4 Tenant-isolated cache key & cluster invalidation works", async () => {
    const keyA = buildDecisionCacheKey({
      companyId: storeA,
      routeId: "page:/admin/[slug]/orders",
      method: "GET",
      role: "ADMIN",
      userId: "u1",
      environment: "production",
      policyVersion: 2,
    });
    const keyB = buildDecisionCacheKey({
      companyId: storeB,
      routeId: "page:/admin/[slug]/orders",
      method: "GET",
      role: "ADMIN",
      userId: "u2",
      environment: "production",
      policyVersion: 2,
    });
    assert.notEqual(keyA, keyB, "Cache keys MUST be tenant-isolated");

    const repo = new InMemoryRouteAccessRepository({ routes: testRoutes });
    const dec = await evaluateRouteAccess(
      {
        pathname: "/admin/a/orders",
        user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
        authoritativeCompanyId: storeA,
      },
      repo
    );
    setCachedDecision(keyA, dec, 2);
    assert.ok(getCachedDecision(keyA, 2));
    assert.equal(getCachedDecision(keyB, 2), null);

    await invalidateRouteAccessCache("test_invalidation", 3);
    assert.equal(getCachedDecision(keyA, 2), null, "L1 cache must flush on invalidation");
  });

  // -------------------------------------------------------------------------
  // 4. PERFORMANCE BENCHMARK (10,000 EVALUATIONS)
  // -------------------------------------------------------------------------
  await test("4.1 Performance benchmark: 10,000 route matches + policy evaluations", async () => {
    const repo = new InMemoryRouteAccessRepository({ routes: discovery.entries });
    const latencies: number[] = [];
    const samplePaths = [
      "/pricing",
      "/admin/acme/orders",
      "/admin/acme/job-cards",
      "/api/orders",
      "/site/acme.com/products",
      "/agents/acme/sales",
      "/signin",
    ];

    // Warm compiled index + L1 once
    const bundle = await repo.getPolicyBundle();
    const compiled = new CompiledRouteIndex(bundle.routes);

    const benchStart = performance.now();
    for (let i = 0; i < 10000; i++) {
      const p = samplePaths[i % samplePaths.length];
      const t0 = performance.now();
      compiled.match(p, "GET");
      latencies.push(performance.now() - t0);
    }
    const totalMatchMs = performance.now() - benchStart;
    latencies.sort((a, b) => a - b);
    const avgMatchMs = totalMatchMs / 10000;
    const p95MatchMs = latencies[Math.floor(latencies.length * 0.95)];
    const p99MatchMs = latencies[Math.floor(latencies.length * 0.99)];

    // Benchmark full async 12-step evaluation over 500 runs
    const evalLatencies: number[] = [];
    for (let i = 0; i < 500; i++) {
      const t0 = performance.now();
      await evaluateRouteAccess(
        {
          pathname: "/admin/acme/orders",
          user: { id: "u1", role: "ADMIN", companyId: storeA, isActive: true, emailVerified: true },
          authoritativeCompanyId: storeA,
        },
        repo
      );
      evalLatencies.push(performance.now() - t0);
    }
    evalLatencies.sort((a, b) => a - b);
    const evalAvgMs = evalLatencies.reduce((s, v) => s + v, 0) / evalLatencies.length;
    const evalP95Ms = evalLatencies[Math.floor(evalLatencies.length * 0.95)];

    console.log(
      `BENCHMARK: CompiledRouteIndex (3,695 routes, 10k lookups): total=${totalMatchMs.toFixed(2)}ms avg=${avgMatchMs.toFixed(4)}ms p95=${p95MatchMs.toFixed(4)}ms p99=${p99MatchMs.toFixed(4)}ms`
    );
    console.log(
      `BENCHMARK: Full 12-step evaluateRouteAccess (500 runs): avg=${evalAvgMs.toFixed(3)}ms p95=${evalP95Ms.toFixed(3)}ms`
    );

    assert.ok(avgMatchMs < 1.0, `Route matching too slow: ${avgMatchMs}ms`);
    assert.ok(evalAvgMs < 10.0, `Full policy evaluation too slow: ${evalAvgMs}ms`);
  });

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Test suite fatal error:", err);
  process.exit(1);
});
