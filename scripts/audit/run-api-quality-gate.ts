/**
 * scripts/audit/run-api-quality-gate.ts
 *
 * Continuous API Quality Gate for SalesmanPro.
 * Executes:
 *  1. Route reconciliation against filesystem (reconcile.ts)
 *  2. Deep static security/DB/rate-limit scan (deep-static-audit.ts)
 *  3. Stage 1 & 2 security remediation verification (stage1-security-remediation.test.ts)
 *  4. Master 8-suite API platform hardening runner (run-all-api-hardening-tests.ts)
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");

const steps: Array<{ label: string; script: string }> = [
  { label: "1. Route Inventory Reconciliation", script: "scripts/audit/reconcile.ts" },
  { label: "2. Deep Static Security & Performance Scan", script: "scripts/audit/deep-static-audit.ts" },
  { label: "3. Stage 1 & 2 Security Remediation Suite", script: "tests/stage1-security-remediation.test.ts" },
  { label: "4. Master 8-Suite API Hardening Runner", script: "tests/run-all-api-hardening-tests.ts" },
];

console.log("==================================================================");
console.log("SALESMANPRO CONTINUOUS API QUALITY GATE");
console.log("==================================================================");

for (const step of steps) {
  console.log(`\n---> [${step.label}] (${step.script})`);
  const res = spawnSync(
    "npx",
    ["ts-node", "-r", "./scripts/register-paths.js", "--project", "tsconfig.worker.json", step.script],
    {
      cwd: ROOT,
      stdio: "inherit",
      shell: true,
    },
  );

  if (res.status !== 0) {
    console.error(`\n[GATE FAILED] ${step.label} exited with code ${res.status}`);
    process.exit(res.status || 1);
  }
}

// Enforce non-negotiable static invariant: zero hardcoded JWT fallback secrets
const auditResults = JSON.parse(
  fs.readFileSync(path.join(ROOT, "scratch/deep-static-audit-results.json"), "utf8"),
);
if (auditResults.summary.hardcodedAuthSecretCount > 0) {
  console.error(
    `\n[GATE FAILED] Detected ${auditResults.summary.hardcodedAuthSecretCount} hardcoded JWT fallback secret(s)!`,
  );
  process.exit(1);
}

console.log("\n==================================================================");
console.log("API QUALITY GATE PASSED: ALL RECONCILIATION, STATIC & HARDENING CHECKS GREEN");
console.log("==================================================================");
process.exit(0);
