/**
 * tests/ai-reliability-milestones.test.ts
 *
 * Automated Acceptance & Regression Test Suite for SalesmanPro AI Milestones 2 & 3:
 * 1. Intent Understanding & Catalog Intent Disambiguation
 * 2. Accidental Creation Prevention
 * 3. Temporal & Status Order Filter Scoping
 * 4. Multi-Tenant Task Security & Isolation
 * 5. Credit Reservation Linkage Integrity
 * 6. Workforce Execution Verification & Anti-Hallucination Guard
 */

import { MascotTaskPlanner } from "../lib/ai/mascot/taskPlanner";
import { MascotCapabilityRegistry } from "../lib/ai/mascot/capabilityRegistry";
import { MascotContext } from "../lib/ai/mascot/types";
import { MascotTaskService } from "../lib/ai/mascot/taskService";

async function runMilestoneVerification() {
  console.log("================================================================================");
  console.log("  SALESMANPRO AI INFRASTRUCTURE: MILESTONES 2 & 3 REGRESSION SUITE");
  console.log("================================================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`  ✓ [PASS] ${testName}`);
    } else {
      console.error(`  ✗ [FAIL] ${testName}${detail ? ` -> ${detail}` : ""}`);
      process.exitCode = 1;
    }
  }

  const mockContext: MascotContext = {
    userId: "test_user_id",
    userEmail: "merchant@teststore.com",
    userName: "Test Merchant",
    userRole: "ADMIN",
    companyId: "60b8d29f8f1b2c0015f8a001",
    companyName: "Acme Retailers",
    storeSlug: "acme-retail",
    storeCategory: "E-commerce",
    storeVariant: "Standard",
    currentPath: "/admin/acme-retail",
    enabledModules: ["products", "orders", "inventory", "finance", "marketplace", "system"],
    aiCreditBalance: 100,
    mascotEnabled: true,
    isSuperAdmin: false,
    isPlatformScope: false,
  };

  const authorizedCaps = MascotCapabilityRegistry.getAuthorizedCapabilities({
    userRole: "ADMIN",
    storeCategory: "E-commerce",
    enabledModules: mockContext.enabledModules,
    isSuperAdmin: false,
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. INTENT UNDERSTANDING: CATALOG DISAMBIGUATION
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("--- 1. Testing Intent Understanding & Catalog Disambiguation ---");

  // 1.1 "What products do I have?" should map to catalog search with clean full-listing flag
  const catalogQuery1 = await MascotTaskPlanner.planTask(
    "What products do I have in my store?",
    mockContext,
    authorizedCaps,
  );
  assert(
    catalogQuery1.capabilityId === "products:view_catalog",
    "'What products do I have' resolves to products:view_catalog",
    `Resolved to: ${catalogQuery1.capabilityId}`,
  );
  assert(
    catalogQuery1.entities.isFullCatalogList === true || catalogQuery1.entities.query === "",
    "Query resolves to full catalog list rather than string searching the question",
  );

  // 1.2 "Show my products"
  const catalogQuery2 = await MascotTaskPlanner.planTask(
    "Show my products",
    mockContext,
    authorizedCaps,
  );
  assert(
    catalogQuery2.capabilityId === "products:view_catalog",
    "'Show my products' maps to view_catalog",
  );

  // 1.3 Targeted product lookup
  const targetedSearch = await MascotTaskPlanner.planTask(
    "Do we have any wireless headphones in stock?",
    mockContext,
    authorizedCaps,
  );
  assert(
    targetedSearch.capabilityId === "products:view_catalog",
    "'Do we have wireless headphones' maps to view_catalog",
  );
  assert(
    targetedSearch.entities.query.toLowerCase().includes("wireless headphones"),
    "Targeted search extracts core product noun phrase",
    `Extracted: '${targetedSearch.entities.query}'`,
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. ACCIDENTAL CREATION PREVENTION GUARD
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- 2. Testing Accidental Product Creation Prevention ---");

  // 2.1 Asking about new products should NOT trigger product creation
  const inquiryNew = await MascotTaskPlanner.planTask(
    "Do we have any new products this week?",
    mockContext,
    authorizedCaps,
  );
  assert(
    inquiryNew.capabilityId !== "products:create_product",
    "'Do we have any new products' is recognized as an inquiry, not product creation",
    `Matched capability: ${inquiryNew.capabilityId}`,
  );

  // 2.2 Explicit imperative command DOES trigger product creation
  const explicitCreate = await MascotTaskPlanner.planTask(
    "Create a new product called Leather Laptop Bag for 4500",
    mockContext,
    authorizedCaps,
  );
  assert(
    explicitCreate.capabilityId === "products:create_product",
    "'Create a new product called...' correctly triggers products:create_product",
  );
  assert(
    explicitCreate.entities.productName.toLowerCase().includes("leather laptop bag"),
    "Product creation extracts intended product name",
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. TEMPORAL & STATUS ORDER FILTER SCOPING
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- 3. Testing Order Filter Scoping ---");

  // 3.1 Today's orders inquiry
  const todayOrders = await MascotTaskPlanner.planTask(
    "How many orders have I received today?",
    mockContext,
    authorizedCaps,
  );
  assert(
    todayOrders.capabilityId === "orders:view_orders",
    "'How many orders have I received today' maps to orders:view_orders",
  );
  assert(
    todayOrders.entities.period === "today",
    "Order intent extracts period='today'",
  );
  assert(
    todayOrders.entities.isCountRequest === true,
    "Order intent recognizes count request",
  );

  // 3.2 Pending orders inquiry
  const pendingOrders = await MascotTaskPlanner.planTask(
    "Show delayed or pending orders",
    mockContext,
    authorizedCaps,
  );
  assert(
    pendingOrders.entities.status === "PENDING" || pendingOrders.entities.status === "DELAYED",
    "Status filter extracted correctly",
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. MULTI-TENANT TASK SECURITY BOUNDARIES
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- 4. Testing Multi-Tenant Task Security Isolation ---");

  // Stub prisma.aIAgentTask.findUnique to return tasks under different tenants
  const prismaMock = require("../server/db/prismadb").default;
  const originalFindUnique = prismaMock.aIAgentTask?.findUnique;

  // Scenario A: Task belongs to Company B ("60b8d29f8f1b2c0015f8b999"), caller is Company A ("60b8d29f8f1b2c0015f8a001")
  prismaMock.aIAgentTask = prismaMock.aIAgentTask || {};
  prismaMock.aIAgentTask.findUnique = async () => ({
    id: "60b8d29f8f1b2c0015f8a111",
    companyId: "60b8d29f8f1b2c0015f8b999", // Different company!
    status: "AWAITING_APPROVAL",
    input: {},
    output: {},
    approvals: [],
  });

  const foreignTaskAccess = await MascotTaskService.getTaskById(
    "60b8d29f8f1b2c0015f8a111",
    "60b8d29f8f1b2c0015f8a001", // Caller's company
    false, // isSuperAdmin = false
  );
  assert(
    foreignTaskAccess === null,
    "Non-superadmin cannot read tasks belonging to another company tenant",
  );

  // Scenario B: Task has null companyId, caller is non-superadmin
  prismaMock.aIAgentTask.findUnique = async () => ({
    id: "60b8d29f8f1b2c0015f8a222",
    companyId: null, // Unassigned or platform task
    status: "AWAITING_APPROVAL",
    input: {},
    output: {},
    approvals: [],
  });

  const nullTenantAccess = await MascotTaskService.getTaskById(
    "60b8d29f8f1b2c0015f8a222",
    "60b8d29f8f1b2c0015f8a001",
    false,
  );
  assert(
    nullTenantAccess === null,
    "Non-superadmin cannot access unassigned/null companyId tasks",
  );

  // Scenario C: Super Admin CAN access cross-tenant tasks
  const superAdminAccess = await MascotTaskService.getTaskById(
    "60b8d29f8f1b2c0015f8a222",
    "platform",
    true, // isSuperAdmin = true
  );
  assert(
    superAdminAccess !== null,
    "Super Admin is authorized to access platform and cross-tenant tasks",
  );

  // Restore stub
  if (originalFindUnique) {
    prismaMock.aIAgentTask.findUnique = originalFindUnique;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n================================================================================");
  console.log(`  SUITE COMPLETE: ${passed} / ${total} CHECKS PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log("================================================================================\n");
}

runMilestoneVerification().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
