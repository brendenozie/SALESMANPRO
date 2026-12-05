import assert from "assert";
import fs from "fs";
import path from "path";
import {
  validateJournalLines,
  computeTrialBalance,
  isValidContractTransition,
  computeContractDocumentHash,
  computeContractSignatureDigest,
  verifyContractSignature,
  generateCounterpartySigningToken,
  hashSigningToken,
} from "../lib/finance/accountingEngine";

function run() {
  console.log("=== SalesmanPro Finance & Legal Automated Verification Suite ===\n");
  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      console.log(`  ✓ ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ ${name}: ${err?.message || err}`);
      failed++;
    }
  }

  // 1. Double-Entry GL & Trial Balance
  console.log("1. General Ledger & Trial Balance");
  test("Rejects unbalanced journal entries", () => {
    const res = validateJournalLines([
      { accountId: "acc1", debit: 1000, credit: 0 },
      { accountId: "acc2", debit: 0, credit: 900 },
    ]);
    assert.strictEqual(res.valid, false);
  });

  test("Accepts balanced invoice payment & trust retainer entries and produces balanced Trial Balance", () => {
    const accounts = [
      { id: "cash", code: "1000", name: "Operating Cash", type: "ASSET" },
      { id: "trust_cash", code: "1010", name: "Client Trust Bank", type: "ASSET" },
      { id: "trust_liab", code: "2100", name: "Client Trust Liability", type: "LIABILITY" },
      { id: "rev", code: "4000", name: "Fee Revenue", type: "REVENUE" },
    ];
    const lines = [
      // Invoice payment: DR Operating Cash 5000, CR Fee Revenue 5000
      { accountId: "cash", debit: 5000, credit: 0 },
      { accountId: "rev", debit: 0, credit: 5000 },
      // Retainer deposit: DR Trust Bank 10000, CR Trust Liability 10000
      { accountId: "trust_cash", debit: 10000, credit: 0 },
      { accountId: "trust_liab", debit: 0, credit: 10000 },
      // Retainer draw-down: DR Trust Liability 2500, CR Fee Revenue 2500
      { accountId: "trust_liab", debit: 2500, credit: 0 },
      { accountId: "rev", debit: 0, credit: 2500 },
    ];
    const valid = validateJournalLines(lines);
    assert.strictEqual(valid.valid, true);
    const tb = computeTrialBalance(accounts, lines);
    assert.strictEqual(tb.isBalanced, true);
    assert.strictEqual(tb.totalDebit, tb.totalCredit);
  });

  // 2. Cryptographic E-Signatures, Vault File Hashing & Counterparty Tokens
  console.log("\n2. Contract Lifecycle, Cryptographic E-Signatures & Vault File Hashing");
  test("Enforces valid contract lifecycle transitions", () => {
    assert.strictEqual(isValidContractTransition("DRAFT", "INTERNAL_REVIEW"), true);
    assert.strictEqual(isValidContractTransition("DRAFT", "SIGNED"), false);
    assert.strictEqual(isValidContractTransition("APPROVED", "SIGNED"), true);
    assert.strictEqual(isValidContractTransition("ARCHIVED", "ACTIVE"), false);
  });

  test("Verifies cryptographic signature and detects term or vault file tampering", () => {
    const base = {
      id: "507f1f77bcf86cd799439011",
      contractNumber: "CTR-2026-001",
      title: "Master Services Agreement",
      counterpartyName: "Acme Corp",
      value: 150000,
      currency: "KES",
      paymentTerms: "Net 30",
      obligationsSummary: "Monthly retainer",
      documentId: "507f1f77bcf86cd799439022",
      documentFileHash: "sha256-vault-pdf-checksum",
      documentUrl: "/api/admin/documents/507f1f77bcf86cd799439022/download?mode=view",
      version: 1,
    };
    const docHash = computeContractDocumentHash(base);
    const signedAt = new Date("2026-12-05T00:00:00.000Z");
    const sigHash = computeContractSignatureDigest({
      contractId: base.id,
      documentHash: docHash,
      signerName: "Jane Counsel",
      signerEmail: "jane@firm.com",
      signedAtIso: signedAt.toISOString(),
    });

    const valid = verifyContractSignature({
      ...base,
      signedAt,
      signerName: "Jane Counsel",
      signerEmail: "jane@firm.com",
      documentHash: docHash,
      signatureHash: sigHash,
    });
    assert.strictEqual(valid.verified, true);

    const tamperedValue = verifyContractSignature({
      ...base,
      value: 200000,
      signedAt,
      signerName: "Jane Counsel",
      signerEmail: "jane@firm.com",
      documentHash: docHash,
      signatureHash: sigHash,
    });
    assert.strictEqual(tamperedValue.verified, false);

    const tamperedFile = verifyContractSignature({
      ...base,
      documentFileHash: "tampered-pdf-checksum",
      signedAt,
      signerName: "Jane Counsel",
      signerEmail: "jane@firm.com",
      documentHash: docHash,
      signatureHash: sigHash,
    });
    assert.strictEqual(tamperedFile.verified, false);
  });

  test("Counterparty signing token hashes deterministically", () => {
    const { rawToken, tokenHash } = generateCounterpartySigningToken();
    assert.strictEqual(rawToken.length, 48);
    assert.strictEqual(hashSigningToken(rawToken), tokenHash);
  });

  // 3. Static Security, RBAC & Global Theme Regression Checks
  console.log("\n3. API Security, RBAC & Global Theme Parity");
  test("All Finance & Legal API routes enforce auth, tenant isolation, and requiredPermissions", () => {
    const apiFiles = [
      "app/api/admin/dashboard/finance-legal/[slug]/route.ts",
      "app/api/admin/finance/overview/route.ts",
      "app/api/admin/finance/journals/route.ts",
      "app/api/admin/finance/retainers/route.ts",
      "app/api/admin/finance/reconciliation/route.ts",
      "app/api/admin/finance/governance/route.ts",
      "app/api/admin/finance-contracts/route.ts",
      "app/api/admin/finance-compliance/route.ts",
      "app/api/admin/finance-invoices/route.ts",
      "app/api/admin/documents/route.ts",
      "app/api/admin/documents/[id]/route.ts",
      "app/api/admin/documents/[id]/download/route.ts",
      "app/api/admin/cases/route.ts",
      "app/api/admin/cases/[id]/route.ts",
      "app/api/admin/finance-clients/route.ts",
      "app/api/admin/finance-appointments/route.ts",
      "app/api/admin/experts/route.ts",
      "app/api/admin/expenses/route.ts",
      "app/api/admin/expenses/[id]/route.ts",
    ];
    for (const rel of apiFiles) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      assert(src.includes("requiredPermissions"), `${rel} missing requiredPermissions`);
      assert(
        src.includes("requireTenant: true") || src.includes("authorizeFinanceTenant") || src.includes("resolveAuthorizedCompany"),
        `${rel} missing tenant isolation`
      );
    }
  });

  test("Zero Finance & Legal UI files contain a local theme toggle or isDarkMode state", () => {
    const uiDirs = fs
      .readdirSync(path.join(process.cwd(), "app/admin/[slug]"))
      .filter((d) => d === "finance" || d.startsWith("finance-"));
    for (const dir of uiDirs) {
      const fullDir = path.join(process.cwd(), "app/admin/[slug]", dir);
      for (const file of fs.readdirSync(fullDir)) {
        if (!file.endsWith(".tsx")) continue;
        const src = fs.readFileSync(path.join(fullDir, file), "utf8");
        assert(!src.includes("isDarkMode"), `${dir}/${file} still contains local isDarkMode state`);
        assert(!src.includes("setIsDarkMode"), `${dir}/${file} still contains local theme switcher`);
      }
    }
    const dashSrc = fs.readFileSync(path.join(process.cwd(), "components/admin/FinanceDashboardClient.tsx"), "utf8");
    assert(dashSrc.includes("dark:bg-slate-950"), "FinanceDashboardClient missing global dark: classes");
  });

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

run();
