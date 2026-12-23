import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const APP_DIR = path.join(ROOT, "app");
const PROGRESS_PATH = path.join(ROOT, "API_AUDIT_PROGRESS.json");

function findRouteFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...findRouteFiles(full));
    else if (/^route\.(ts|js|tsx|jsx)$/.test(entry.name)) results.push(full);
  }
  return results.sort();
}

function main() {
  const diskFiles = findRouteFiles(APP_DIR).map((f) => path.relative(ROOT, f).replace(/\\/g, "/"));
  const progress = JSON.parse(fs.readFileSync(PROGRESS_PATH, "utf8"));

  const ledgerFiles = new Set<string>();
  const apiIds = new Set<string>();
  const duplicates: string[] = [];

  for (const h of progress.handlers) {
    ledgerFiles.add(h.routeFile);
    if (apiIds.has(h.apiId)) duplicates.push(h.apiId);
    apiIds.add(h.apiId);
  }

  const missingOnLedger = diskFiles.filter((f) => !ledgerFiles.has(f));
  const extraOnLedger = Array.from(ledgerFiles).filter((f) => !diskFiles.includes(f));

  const report = {
    diskRouteFiles: diskFiles.length,
    ledgerRouteFiles: ledgerFiles.size,
    ledgerHandlers: progress.handlers.length,
    duplicateApiIds: duplicates.length,
    missingOnLedger: missingOnLedger.length,
    extraOnLedger: extraOnLedger.length,
    statusCounts: progress.summary.auditStatusCounts,
    reconciled: duplicates.length === 0 && missingOnLedger.length === 0 && extraOnLedger.length === 0,
  };

  console.log(JSON.stringify(report, null, 2));
  if (!report.reconciled) {
    for (const file of missingOnLedger.slice(0, 20)) console.error(`Not in the ledger: ${file}`);
    for (const file of extraOnLedger.slice(0, 20)) console.error(`No longer exists: ${file}`);
    console.error("Run `npm run audit:api:update` and commit the result. New routes are added as NOT VERIFIED.");
    process.exit(1);
  }
}

main();
