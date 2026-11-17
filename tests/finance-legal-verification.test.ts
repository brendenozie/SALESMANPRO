/**
 * tests/finance-legal-verification.test.ts
 *
 * Comprehensive security, tenant-isolation, routing, and business-logic
 * verification suite for the SalesmanPro Finance & Legal (finance-legal) system.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  [FAIL] ${name}: ${err?.message || err}`);
    process.exitCode = 1;
  }
}

console.log("==================================================================");
console.log("SALESMANPRO FINANCE & LEGAL (finance-legal) VERIFICATION SUITE");
console.log("==================================================================\n");

// 1. Tenant Isolation & Auth Enforcement across all Finance & Legal APIs
const tenantProtectedRoutes = [
  "app/api/admin/finance/overview/route.ts",
  "app/api/admin/finance/pnl/route.ts",
  "app/api/admin/finance/cash-flow/route.ts",
  "app/api/admin/finance/receivables/route.ts",
  "app/api/admin/finance/payables/route.ts",
  "app/api/admin/dashboard/finance-legal/[slug]/route.ts",
  "app/api/admin/finance-clients/route.ts",
  "app/api/admin/finance-appointments/route.ts",
  "app/api/admin/finance-invoices/route.ts",
  "app/api/admin/cases/route.ts",
  "app/api/admin/documents/route.ts",
];

for (const route of tenantProtectedRoutes) {
  check(`Tenant isolation helper used in ${route}`, () => {
    const src = readRel(route);
    assert.ok(
      src.includes("authorizeFinanceTenant") || src.includes("resolveAuthorizedCompany"),
      `${route} must enforce authorizeFinanceTenant or resolveAuthorizedCompany`
    );
  });
}

const idRoutes = [
  "app/api/admin/expenses/[id]/route.ts",
  "app/api/admin/finance-clients/[clientId]/route.ts",
  "app/api/admin/finance-appointments/[clientId]/route.ts",
  "app/api/admin/finance-invoices/[id]/route.ts",
  "app/api/admin/cases/[id]/route.ts",
  "app/api/admin/documents/[id]/route.ts",
  "app/api/admin/etims/config/route.ts",
];

for (const route of idRoutes) {
  check(`Record-level tenant isolation enforced in ${route}`, () => {
    const src = readRel(route);
    assert.ok(
      src.includes("resolveAuthorizedCompany"),
      `${route} must enforce resolveAuthorizedCompany`
    );
  });
}

// 2. Security & Integrity Regression Checks
check("No plaintext default_password in finance-clients/route.ts", () => {
  const src = readRel("app/api/admin/finance-clients/route.ts");
  assert.ok(!src.includes("default_password"), "Plaintext default_password must not exist");
  assert.ok(src.includes("bcrypt.hash"), "Must hash generated credentials with bcrypt");
});

check("No placeholder-url.com in DocumentsClient.tsx", () => {
  const src = readRel("app/admin/[slug]/finance-documents/DocumentsClient.tsx");
  assert.ok(!src.includes("placeholder-url.com"), "Must not use fake placeholder-url.com");
  assert.ok(src.includes("uploadMediaFile"), "Must use real uploadMediaFile engine");
});

check("No Credentials header typo in DocumentsClient.tsx", () => {
  const src = readRel("app/admin/[slug]/finance-documents/DocumentsClient.tsx");
  assert.ok(!src.includes("Credentials:"), "Must use fetch option credentials: 'include'");
});

check("documents/route.ts uses shared prismadb singleton and filters by companyId", () => {
  const src = readRel("app/api/admin/documents/route.ts");
  assert.ok(!src.includes("new PrismaClient()"), "Must not instantiate new PrismaClient()");
  assert.ok(src.includes("where: { companyId }"), "Must filter documents by companyId");
});

check("finance-clients/[clientId] and finance-appointments/[clientId] read params.clientId", () => {
  const clientSrc = readRel("app/api/admin/finance-clients/[clientId]/route.ts");
  const apptSrc = readRel("app/api/admin/finance-appointments/[clientId]/route.ts");
  assert.ok(clientSrc.includes("params?.clientId"), "Must read params?.clientId");
  assert.ok(apptSrc.includes("params?.clientId"), "Must read params?.clientId");
});

check("cases/[id]/route.ts does not select nonexistent Expert.name", () => {
  const src = readRel("app/api/admin/cases/[id]/route.ts");
  assert.ok(!src.includes("select: { id: true, name: true, image: true }"), "Expert has no name field");
});

// 3. No Stubbed / Hardcoded Dashboard or Client Portal Data
check("dashboard/finance-legal/[slug]/route.ts has no stubbed revenueGrowth array", () => {
  const src = readRel("app/api/admin/dashboard/finance-legal/[slug]/route.ts");
  assert.ok(!src.includes("15000, 22000, 18000, 29000"), "Must not return stubbed revenueGrowth");
});

check("Client Portal (site/[slug]/finance/profile/page.tsx) has no hardcoded mock net worth or NDA", () => {
  const src = readRel("app/site/[slug]/finance/profile/page.tsx");
  assert.ok(!src.includes("2,450,293.00"), "Must not render hardcoded fake net worth");
  assert.ok(!src.includes("NDA Agreement v2.pdf"), "Must not render hardcoded fake NDA");
  assert.ok(!src.includes("Johnson & Partners"), "Must not render hardcoded fake transactions");
});

check("Client Portal API (/api/site/[slug]/me/finance) scopes invoices, cases, appointments to company + user", () => {
  const src = readRel("app/api/site/[slug]/me/finance/route.ts");
  assert.ok(src.includes("companyId: company.id"), "Must scope to resolved company.id");
  assert.ok(src.includes("prisma.invoice.findMany"), "Must query client invoices");
  assert.ok(src.includes("prisma.case.findMany"), "Must query client cases");
  assert.ok(src.includes("prisma.financeAppointment.findMany"), "Must query client appointments");
});

// 4. Navigation & Dashboard Link Integrity
check("CATEGORY_MENUS.ts Finance & Legal includes Financial Hub and finance-clients", () => {
  const src = readRel("constant/CATEGORY_MENUS.ts");
  assert.ok(src.includes('label: "Financial Hub"'), "Financial Hub must be in Finance & Legal menu");
  assert.ok(src.includes("/admin/${adminSlug}/finance-clients"), "Clients must route to finance-clients");
});

check("FinanceDashboardClient.tsx links only to valid finance-* / finance routes", () => {
  const src = readRel("components/admin/FinanceDashboardClient.tsx");
  assert.ok(src.includes("/finance-clients"), "Must link to /finance-clients");
  assert.ok(src.includes("/finance-cases"), "Must link to /finance-cases");
  assert.ok(src.includes("/finance-invoices"), "Must link to /finance-invoices");
  assert.ok(src.includes("/finance-appointments"), "Must link to /finance-appointments");
  assert.ok(!src.includes("/contracts`"), "Must not link to nonexistent /contracts route");
  assert.ok(!src.includes("/revenue`"), "Must not link to nonexistent /revenue route");
});

// 5. Expense State Machine Transition Check
check("expenses/[id]/route.ts enforces valid expense status transitions and audit logging", () => {
  const src = readRel("app/api/admin/expenses/[id]/route.ts");
  assert.ok(src.includes("ALLOWED_EXPENSE_TRANSITIONS"), "Must enforce expense status transitions");
  assert.ok(src.includes("prisma.auditLog.create"), "Must record audit trail on status change/delete");
});

console.log(`\n==================================================================`);
console.log(`VERIFICATION COMPLETE: ${passed} checks passed.`);
console.log(`==================================================================`);

// 6. Milestone 4A/4B/4C Route & Menu Checks
const milestone4Routes = [
  "app/api/admin/finance/accounts/route.ts",
  "app/api/admin/finance/journals/route.ts",
  "app/api/admin/finance/budgets/route.ts",
  "app/api/admin/finance-contracts/route.ts",
  "app/api/admin/finance-compliance/route.ts",
];

for (const route of milestone4Routes) {
  check(`Tenant isolation helper used in ${route}`, () => {
    const src = readRel(route);
    assert.ok(src.includes("authorizeFinanceTenant"), `${route} must enforce authorizeFinanceTenant`);
  });
}

check("CATEGORY_MENUS.ts Finance & Legal includes Contracts and Compliance & Risk", () => {
  const src = readRel("constant/CATEGORY_MENUS.ts");
  assert.ok(src.includes("/admin/${adminSlug}/finance-contracts"), "Contracts must be in Finance & Legal menu");
  assert.ok(src.includes("/admin/${adminSlug}/finance-compliance"), "Compliance & Risk must be in Finance & Legal menu");
});

check("InvoicesClient.tsx uses full /api/admin/invoices engine and RECORD_PAYMENT", () => {
  const src = readRel("app/admin/[slug]/finance-invoices/InvoicesClient.tsx");
  assert.ok(src.includes("/admin/invoices"), "Must use /api/admin/invoices");
  assert.ok(src.includes("RECORD_PAYMENT"), "Must support partial payment recording");
  assert.ok(!src.includes("Credentials:"), "Must not use Credentials header typo");
});

// 7. Double-Entry Accounting & Contract Lifecycle Unit Tests
import {
  validateJournalLines,
  computeTrialBalance,
  isValidContractTransition,
  roundMoney,
} from "../lib/finance/accountingEngine";

check("accountingEngine: roundMoney avoids floating-point drift", () => {
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(roundMoney(100.555), 100.56);
});

check("accountingEngine: validateJournalLines accepts balanced entry & rejects unbalanced/invalid", () => {
  const ok = validateJournalLines([
    { accountId: "acc1", debit: 1500.5, credit: 0 },
    { accountId: "acc2", debit: 0, credit: 1500.5 },
  ]);
  assert.equal(ok.valid, true);
  assert.equal(ok.totalDebit, 1500.5);

  const unbalanced = validateJournalLines([
    { accountId: "acc1", debit: 1500, credit: 0 },
    { accountId: "acc2", debit: 0, credit: 1400 },
  ]);
  assert.equal(unbalanced.valid, false);

  const negative = validateJournalLines([
    { accountId: "acc1", debit: -100, credit: 0 },
    { accountId: "acc2", debit: 0, credit: -100 },
  ]);
  assert.equal(negative.valid, false);
});

check("accountingEngine: computeTrialBalance balances across Asset, Liability, Revenue, Expense", () => {
  const tb = computeTrialBalance(
    [
      { id: "a1", code: "1000", name: "Cash", type: "ASSET", openingBalance: 0 },
      { id: "a2", code: "4000", name: "Legal Revenue", type: "REVENUE", openingBalance: 0 },
      { id: "a3", code: "5000", name: "Rent Expense", type: "EXPENSE", openingBalance: 0 },
    ],
    [
      { accountId: "a1", debit: 5000, credit: 0 },
      { accountId: "a2", debit: 0, credit: 5000 },
      { accountId: "a3", debit: 1200, credit: 0 },
      { accountId: "a1", debit: 0, credit: 1200 },
    ]
  );
  assert.equal(tb.isBalanced, true);
  assert.equal(tb.totalDebit, 5000);
  assert.equal(tb.totalCredit, 5000);
});

check("accountingEngine: isValidContractTransition enforces lifecycle stages", () => {
  assert.equal(isValidContractTransition("DRAFT", "INTERNAL_REVIEW"), true);
  assert.equal(isValidContractTransition("LEGAL_REVIEW", "APPROVED"), true);
  assert.equal(isValidContractTransition("SIGNED", "ACTIVE"), true);
  assert.equal(isValidContractTransition("DRAFT", "ACTIVE"), false);
  assert.equal(isValidContractTransition("ARCHIVED", "ACTIVE"), false);
});

// 8. Cross-Module Enhancements Verification
check("autoPostToLedger wired into invoices/[id] and expenses/[id]", () => {
  const invSrc = readRel("app/api/admin/invoices/[id]/route.ts");
  const expSrc = readRel("app/api/admin/expenses/[id]/route.ts");
  assert.ok(invSrc.includes("autoPostToLedger"), "Invoice payment must auto-post to General Ledger");
  assert.ok(expSrc.includes("autoPostToLedger"), "Paid expense must auto-post to General Ledger");
});

check("Contract-to-Invoice & Notification triggers wired", () => {
  const ctrApi = readRel("app/api/admin/finance-contracts/route.ts");
  const compApi = readRel("app/api/admin/finance-compliance/route.ts");
  const ctrUi = readRel("app/admin/[slug]/finance-contracts/ContractsClient.tsx");
  assert.ok(ctrApi.includes("GENERATE_INVOICE"), "Contracts API must support GENERATE_INVOICE");
  assert.ok(ctrApi.includes("emitFinanceLegalNotification"), "Contracts API must emit expiry notifications");
  assert.ok(compApi.includes("emitFinanceLegalNotification"), "Compliance API must emit overdue notifications");
  assert.ok(ctrUi.includes("Generate Invoice"), "Contracts UI must expose Generate Invoice action");
});

check("CSV exports wired in Accounting, Contracts, and Compliance UIs", () => {
  const accUi = readRel("app/admin/[slug]/finance/AccountingAndBudgetsTabs.tsx");
  const ctrUi = readRel("app/admin/[slug]/finance-contracts/ContractsClient.tsx");
  const compUi = readRel("app/admin/[slug]/finance-compliance/ComplianceClient.tsx");
  assert.ok(accUi.includes("downloadCsv"), "Accounting UI must support CSV export");
  assert.ok(ctrUi.includes("downloadCsv"), "Contracts UI must support CSV export");
  assert.ok(compUi.includes("downloadCsv"), "Compliance UI must support CSV export");
});
