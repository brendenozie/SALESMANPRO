/**
 * tests/staff-rbac-authorization.test.ts
 *
 * Comprehensive automated positive & negative test suite for SalesmanPro's
 * Staff Management, RBAC, Route Protection, Store Scoping, and Tenant Isolation.
 *
 * Covers all 12 required acceptance validation scenarios.
 */

import assert from "assert";
import fs from "fs";
import path from "path";
import {
  ALL_PERMISSION_IDS,
  AuthorizationContext,
  ROLE_TEMPLATES,
  ROLE_TEMPLATE_MAP,
  buildPermissionPreview,
  canAccessResource,
  canAccessRoute,
  canAccessStore,
  getFallbackPermissionsForLegacyStaff,
  getRecommendedStaffLandingPath,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  matchAdminRoutePolicy,
  normalizePermissions,
} from "@/lib/rbac";
import {
  canAccessDashboard,
  isAccountActive,
  isConsumerOnlyAccount,
} from "@/lib/auth/authorization";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ✗ ${name}\n    ${err?.message || err}`);
  }
}

function makeCtx(overrides: Partial<AuthorizationContext>): AuthorizationContext {
  const perms = overrides.permissions || [];
  return {
    authorized: true,
    httpStatus: 200,
    userId: "507f1f77bcf86cd799439011",
    userRole: "STAFF",
    companyId: "507f1f77bcf86cd799439022",
    isSuperAdmin: false,
    isCompanyOwner: false,
    isStaff: true,
    staffProfileId: "507f1f77bcf86cd799439033",
    roleId: "507f1f77bcf86cd799439044",
    roleName: "Cashier",
    accessScope: "ASSIGNED_STORES",
    assignedLocationIds: ["loc_store_a"],
    permissions: perms,
    permissionSet: new Set(perms),
    employmentStatus: "ACTIVE",
    authVersion: 1,
    ...overrides,
  };
}

console.log("\n=== SalesmanPro Staff RBAC & Authorization Test Suite ===\n");

// ---------------------------------------------------------------------------
// 1. Staff cannot access unassigned routes
// ---------------------------------------------------------------------------
console.log("1. Unassigned Route Protection");
const cashierCtx = makeCtx({
  roleName: "Cashier",
  permissions: ROLE_TEMPLATE_MAP.get("cashier")!.permissions,
});

test("Cashier is blocked from /admin/acme/staff-payroll", () => {
  const res = canAccessRoute(cashierCtx, "/admin/acme/staff-payroll");
  assert.strictEqual(res.allowed, false);
});

test("Cashier is blocked from /admin/acme/finance", () => {
  const res = canAccessRoute(cashierCtx, "/admin/acme/finance");
  assert.strictEqual(res.allowed, false);
});

test("Cashier is blocked from /admin/acme/settings", () => {
  const res = canAccessRoute(cashierCtx, "/admin/acme/settings");
  assert.strictEqual(res.allowed, false);
});

test("Cashier is blocked from /admin/acme/staff-roles", () => {
  const res = canAccessRoute(cashierCtx, "/admin/acme/staff-roles");
  assert.strictEqual(res.allowed, false);
});

test("Cashier is blocked from owner-only /admin/acme/db-management", () => {
  const res = canAccessRoute(cashierCtx, "/admin/acme/db-management");
  assert.strictEqual(res.allowed, false);
});

// ---------------------------------------------------------------------------
// 2. Staff cannot access unassigned stores
// ---------------------------------------------------------------------------
console.log("\n2. Store & Branch Scope Isolation");
test("Store A staff can access Store A", () => {
  assert.strictEqual(canAccessStore(cashierCtx, "loc_store_a"), true);
});

test("Store A staff is blocked from Store B", () => {
  assert.strictEqual(canAccessStore(cashierCtx, "loc_store_b"), false);
});

test("Store A staff is blocked from Store B resource even in same company", () => {
  assert.strictEqual(
    canAccessResource(cashierCtx, {
      companyId: "507f1f77bcf86cd799439022",
      locationId: "loc_store_b",
    }),
    false,
  );
});

// ---------------------------------------------------------------------------
// 3. Staff cannot access unauthorized APIs (Static + Engine Verification)
// ---------------------------------------------------------------------------
console.log("\n3. API Authorization & P0 Vulnerability Regression Checks");
const ROOT = path.resolve(__dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("settings/users/[id] enforces ADMIN/SUPER_ADMIN + tenant check + blocks SUPER_ADMIN escalation", () => {
  const src = readSrc("app/api/admin/settings/users/[id]/route.ts");
  assert(src.includes('allowedRoles: ["ADMIN", "SUPER_ADMIN"]'));
  assert(src.includes("PRIVILEGED_PLATFORM_ROLES"));
  assert(src.includes("targetCompanyId !== context.companyId"));
});

test("db/backup is restricted strictly to SUPER_ADMIN and removed from middleware public exemptions", () => {
  const backupSrc = readSrc("app/api/admin/db/backup/route.ts");
  const mwSrc = readSrc("middleware.ts");
  assert(backupSrc.includes('allowedRoles: ["SUPER_ADMIN"]'));
  assert(!backupSrc.includes('allowedRoles: ["ADMIN", "SUPER_ADMIN"]'));
  assert(!mwSrc.includes('pathname.startsWith("/api/admin/db/backup")'));
});

test("appCompanyResolver does NOT blindly accept arbitrary preferredCompanyId", () => {
  const src = readSrc("lib/auth/appCompanyResolver.ts");
  assert(!src.includes("where: { id: preferredCompanyId }"));
  assert(src.includes('employmentStatus: "ACTIVE"'));
});

test("pos/session requires authentication and removes !session?.user?.id bypass", () => {
  const src = readSrc("app/api/pos/session/route.ts");
  assert(!src.includes("|| !session?.user?.id"));
  assert(src.includes("resolveAuthorizedCompany"));
});

test("analytics/revenue and driver/shift/[shiftId] require getAuthSession and tenant/owner verification", () => {
  const revSrc = readSrc("app/api/analytics/revenue/route.ts");
  const drvSrc = readSrc("app/api/driver/shift/[shiftId]/route.ts");
  assert(revSrc.includes("getAuthSession") && revSrc.includes("resolveAuthorizedCompany"));
  assert(drvSrc.includes("getAuthSession") && drvSrc.includes("resolveAuthorizedCompany"));
});

test("handover removes raw decode() replay fallback and hardcoded fallback secret", () => {
  const hRoute = readSrc("app/api/auth/handover/route.ts");
  const hLib = readSrc("lib/auth/handover.ts");
  assert(!hRoute.includes("fallbackSession"));
  assert(!hLib.includes("default-salesmanpro-handover-secret"));
});

test("Core staff/roles/payroll/withdrawals/inventory/orders/products APIs enforce requiredPermissions", () => {
  assert(readSrc("app/api/admin/staff/route.ts").includes('requiredPermissions: ["staff.view"]'));
  assert(readSrc("app/api/admin/staff/route.ts").includes('requiredPermissions: ["staff.create"]'));
  assert(readSrc("app/api/admin/staff/[id]/route.ts").includes('requiredPermissions: ["staff.delete"]'));
  assert(readSrc("app/api/admin/roles/route.ts").includes('requiredPermissions: ["roles.manage"]'));
  assert(readSrc("app/api/admin/payroll/route.ts").includes('requiredPermissions: ["payroll.view", "payroll.manage"]'));
  assert(readSrc("app/api/admin/withdrawals/route.ts").includes('requiredPermissions: ["finance.approve"]'));
  assert(readSrc("app/api/admin/inventory/adjust/route.ts").includes('requiredPermissions: ["inventory.adjust"]'));
  assert(readSrc("app/api/admin/orders/route.ts").includes('requiredPermissions: ["orders.view", "orders.process"]'));
  // Whoever manages a restaurant also manages its menu.
  assert(readSrc("app/api/admin/products/route.ts").includes('requiredPermissions: ["products.create", "restaurant.manage"]'));
});

// ---------------------------------------------------------------------------
// 4. Staff cannot perform unauthorized actions
// ---------------------------------------------------------------------------
console.log("\n4. Action-Level Authorization");
test("Cashier cannot adjust inventory, approve payouts, or assign roles", () => {
  assert.strictEqual(hasPermission(cashierCtx, "inventory.adjust"), false);
  assert.strictEqual(hasPermission(cashierCtx, "finance.approve"), false);
  assert.strictEqual(hasPermission(cashierCtx, "staff.assign_roles"), false);
  assert.strictEqual(hasAllPermissions(cashierCtx, ["pos.access", "pos.discount"]), false);
});

test("OWN_RECORDS scope blocks access to another employee's record", () => {
  const riderCtx = makeCtx({
    roleName: "Delivery Rider",
    accessScope: "OWN_RECORDS",
    permissions: ROLE_TEMPLATE_MAP.get("delivery_rider")!.permissions,
  });
  assert.strictEqual(
    canAccessResource(riderCtx, {
      companyId: "507f1f77bcf86cd799439022",
      ownerUserId: "other_user_id",
    }),
    false,
  );
  assert.strictEqual(
    canAccessResource(riderCtx, {
      companyId: "507f1f77bcf86cd799439022",
      ownerUserId: riderCtx.userId,
    }),
    true,
  );
});

// ---------------------------------------------------------------------------
// 5. Staff cannot access another company's information
// ---------------------------------------------------------------------------
console.log("\n5. Cross-Company Tenant Isolation");
test("Staff is blocked from accessing resources of another company", () => {
  assert.strictEqual(
    canAccessResource(cashierCtx, {
      companyId: "507f1f77bcf86cd799439999",
      locationId: "loc_store_a",
    }),
    false,
  );
});

test("Company owner is blocked from accessing another company's resources", () => {
  const ownerCtx = makeCtx({
    isCompanyOwner: true,
    isStaff: false,
    userRole: "ADMIN",
    permissions: ALL_PERMISSION_IDS,
  });
  assert.strictEqual(
    canAccessResource(ownerCtx, { companyId: "507f1f77bcf86cd799439999" }),
    false,
  );
});

// ---------------------------------------------------------------------------
// 6. Staff can access all explicitly authorized features
// ---------------------------------------------------------------------------
console.log("\n6. Authorized Feature Access (Positive Tests)");
test("Cashier can access POS, create sales, and view products/inventory", () => {
  assert.strictEqual(hasPermission(cashierCtx, "pos.access"), true);
  assert.strictEqual(hasPermission(cashierCtx, "pos.create_sale"), true);
  assert.strictEqual(hasPermission(cashierCtx, "inventory.view"), true);
  assert.strictEqual(canAccessRoute(cashierCtx, "/admin/acme/pos").allowed, true);
});

test("Accountant can access finance, payroll view, and financial reports", () => {
  const accCtx = makeCtx({
    roleName: "Accountant",
    accessScope: "COMPANY",
    permissions: ROLE_TEMPLATE_MAP.get("accountant")!.permissions,
  });
  assert.strictEqual(canAccessRoute(accCtx, "/admin/acme/finance").allowed, true);
  assert.strictEqual(canAccessRoute(accCtx, "/admin/acme/staff-payroll").allowed, true);
  assert.strictEqual(hasPermission(accCtx, "finance.reports"), true);
  assert.strictEqual(hasPermission(accCtx, "finance.approve"), false);
});

test("22 default role templates are defined and valid", () => {
  assert.strictEqual(ROLE_TEMPLATES.length, 22);
  for (const tpl of ROLE_TEMPLATES) {
    assert(tpl.permissions.length > 0, `Template ${tpl.key} must have permissions`);
  }
});

// ---------------------------------------------------------------------------
// 7. Permission changes, normalization & preview
// ---------------------------------------------------------------------------
console.log("\n7. Permission Normalization, Individual Grants/Revocations & Preview");
test("normalizePermissions supports canonical strings, POS_* strings, and legacy matrix objects", () => {
  const normalized = normalizePermissions([
    "pos.access",
    "POS_DISCOUNT",
    { module: "Inventory", create: true, view: "ALL", edit: "NONE", delete: "NONE" },
  ]);
  assert(normalized.includes("pos.access"));
  assert(normalized.includes("pos.discount"));
  assert(normalized.includes("inventory.create"));
  assert(normalized.includes("inventory.view"));
});

test("buildPermissionPreview accurately computes grants, revocations, and landing path", () => {
  const preview = buildPermissionPreview({
    slug: "acme",
    rolePermissions: ["pos.access", "pos.create_sale", "inventory.view"],
    grantedPermissions: ["pos.discount"],
    revokedPermissions: ["inventory.view"],
    accessScope: "ASSIGNED_STORES",
    assignedStoreNames: ["Nairobi Branch"],
  });
  assert(preview.effectivePermissions.includes("pos.discount"));
  assert(!preview.effectivePermissions.includes("inventory.view"));
  assert.strictEqual(preview.recommendedLandingPath, "/admin/acme/pos");
  assert(preview.cannot.some((c) => c.includes("Nairobi Branch")));
});

// ---------------------------------------------------------------------------
// 8. Disabled / suspended / portal-only users lose access
// ---------------------------------------------------------------------------
console.log("\n8. Deactivated, Suspended & Non-Operator Enforcement");
test("isAccountActive blocks isActive=false, SUSPENDED, and INACTIVE", () => {
  assert.strictEqual(isAccountActive(false, "ACTIVE"), false);
  assert.strictEqual(isAccountActive(true, "SUSPENDED"), false);
  assert.strictEqual(isAccountActive(true, "INACTIVE"), false);
  assert.strictEqual(isAccountActive(true, "ACTIVE"), true);
});

test("STUDENT and PARENT are blocked from canAccessDashboard even with companyId/hasTenantAccess", () => {
  assert.strictEqual(
    canAccessDashboard({ role: "STUDENT", companyId: "507f1f77bcf86cd799439022", hasTenantAccess: true, isActive: true }),
    false,
  );
  assert.strictEqual(
    canAccessDashboard({ role: "PARENT", companyId: "507f1f77bcf86cd799439022", hasTenantAccess: true, isActive: true }),
    false,
  );
});

test("Unauthorized/deactivated context fails all permission, route, and store checks", () => {
  const deniedCtx = makeCtx({ authorized: false, httpStatus: 403, permissions: ALL_PERMISSION_IDS });
  assert.strictEqual(hasPermission(deniedCtx, "pos.access"), false);
  assert.strictEqual(canAccessRoute(deniedCtx, "/admin/acme/pos").allowed, false);
  assert.strictEqual(canAccessStore(deniedCtx, "loc_store_a"), false);
});

// ---------------------------------------------------------------------------
// 9. Multiple store assignments work
// ---------------------------------------------------------------------------
console.log("\n9. Multiple Store Assignments");
test("Staff assigned to Store A & Store B can access both, but not Store C", () => {
  const multiStoreMgr = makeCtx({
    roleName: "Store Manager",
    accessScope: "ASSIGNED_STORES",
    assignedLocationIds: ["loc_store_a", "loc_store_b"],
    permissions: ROLE_TEMPLATE_MAP.get("store_manager")!.permissions,
  });
  assert.strictEqual(canAccessStore(multiStoreMgr, "loc_store_a"), true);
  assert.strictEqual(canAccessStore(multiStoreMgr, "loc_store_b"), true);
  assert.strictEqual(canAccessStore(multiStoreMgr, "loc_store_c"), false);
});

// ---------------------------------------------------------------------------
// 10. Owners retain authorized administrative access
// ---------------------------------------------------------------------------
console.log("\n10. Company Owner Access Preservation");
test("Company owner retains full access to all company routes, stores, and permissions", () => {
  const ownerCtx = makeCtx({
    isCompanyOwner: true,
    isStaff: false,
    userRole: "ADMIN",
    accessScope: "COMPANY",
    permissions: ALL_PERMISSION_IDS,
  });
  assert.strictEqual(hasPermission(ownerCtx, "finance.approve"), true);
  assert.strictEqual(hasPermission(ownerCtx, "roles.manage"), true);
  assert.strictEqual(canAccessRoute(ownerCtx, "/admin/acme/db-management").allowed, true);
  assert.strictEqual(canAccessStore(ownerCtx, "any_branch_in_company"), true);
});

// ---------------------------------------------------------------------------
// 11. SUPER_ADMIN functionality remains intact
// ---------------------------------------------------------------------------
console.log("\n11. SUPER_ADMIN Preservation");
test("SUPER_ADMIN retains platform-wide access across companies, routes, and permissions", () => {
  const superCtx = makeCtx({
    isSuperAdmin: true,
    isStaff: false,
    userRole: "SUPER_ADMIN",
    permissions: ALL_PERMISSION_IDS,
  });
  assert.strictEqual(hasPermission(superCtx, "settings.company"), true);
  assert.strictEqual(canAccessRoute(superCtx, "/admin/acme/staff-roles").allowed, true);
  assert.strictEqual(canAccessResource(superCtx, { companyId: "any_other_company" }), true);
});

// ---------------------------------------------------------------------------
// 12. Consumer & Public Storefront Access Unaffected
// ---------------------------------------------------------------------------
console.log("\n12. Consumer & Legacy Fallback Behavior");
test("Consumer account is accurately identified and blocked from admin dashboard", () => {
  const consumer = { role: "CONSUMER", isActive: true, emailVerified: true };
  assert.strictEqual(isConsumerOnlyAccount(consumer), true);
  assert.strictEqual(canAccessDashboard(consumer), false);
});

test("Legacy staff fallback grants least-privilege permissions (no finance.approve or roles.manage)", () => {
  const fallback = getFallbackPermissionsForLegacyStaff({ userRole: "STAFF", posRole: "CASHIER" });
  assert(fallback.includes("pos.access"));
  assert(!fallback.includes("finance.approve"));
  assert(!fallback.includes("roles.manage"));
  assert.strictEqual(matchAdminRoutePolicy("/admin/acme/pos/kds")?.prefix, "pos/kds");
  assert.strictEqual(getRecommendedStaffLandingPath("acme", ["inventory.view"]), "/admin/acme/inventory");
});

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);
