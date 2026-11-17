import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const PROGRESS_PATH = path.join(ROOT, "API_AUDIT_PROGRESS.json");
const CSV_PATH = path.join(ROOT, "API_INDIVIDUAL_SCORECARD.csv");

export interface HandlerAssessment {
  apiId: string;
  functional: number; // /20
  security: number; // /20
  database: number; // /15
  performance: number; // /15
  cache: number; // /10
  validationResponse: number; // /10
  resilience: number; // /5
  observability: number; // /5
  runtimeVerificationScore: number | null;
  status: "NOT VERIFIED" | "IN PROGRESS" | "PASS" | "PASS WITH WARNINGS" | "FAIL" | "BLOCKED";
  codeInspected: boolean;
  securityTested: boolean;
  functionalTested: boolean;
  performanceTested: boolean;
  notes: string;
}

function main() {
  const inputFile = process.argv[2];
  if (!inputFile) {
    console.error("Usage: ts-node record-batch.ts <assessments.json>");
    process.exit(1);
  }

  const assessments: HandlerAssessment[] = JSON.parse(
    fs.readFileSync(path.resolve(ROOT, inputFile), "utf8"),
  );
  const progress = JSON.parse(fs.readFileSync(PROGRESS_PATH, "utf8"));

  const map = new Map<string, any>();
  for (const h of progress.handlers) {
    if (map.has(h.apiId)) {
      throw new Error(`Duplicate apiId in ledger: ${h.apiId}`);
    }
    map.set(h.apiId, h);
  }

  const scoreDetailsMap = new Map<string, HandlerAssessment>();

  for (const a of assessments) {
    const existing = map.get(a.apiId);
    if (!existing) {
      throw new Error(`Unknown apiId in assessment: ${a.apiId}`);
    }
    const codeQualityScore =
      a.functional +
      a.security +
      a.database +
      a.performance +
      a.cache +
      a.validationResponse +
      a.resilience +
      a.observability;

    existing.codeInspected = a.codeInspected;
    existing.securityTested = a.securityTested;
    existing.functionalTested = a.functionalTested;
    existing.performanceTested = a.performanceTested;
    existing.codeQualityScore = codeQualityScore;
    existing.runtimeVerificationScore = a.runtimeVerificationScore;
    existing.totalScore = codeQualityScore;
    existing.status = a.status;
    existing.notes = a.notes;
    existing.dimensions = {
      functional: a.functional,
      security: a.security,
      database: a.database,
      performance: a.performance,
      cache: a.cache,
      validationResponse: a.validationResponse,
      resilience: a.resilience,
      observability: a.observability,
    };
    scoreDetailsMap.set(a.apiId, a);
  }

  // Recompute status counts
  const statusCounts: Record<string, number> = {
    "NOT VERIFIED": 0,
    "IN PROGRESS": 0,
    PASS: 0,
    "PASS WITH WARNINGS": 0,
    FAIL: 0,
    BLOCKED: 0,
  };
  for (const h of progress.handlers) {
    statusCounts[h.status] = (statusCounts[h.status] || 0) + 1;
  }
  progress.summary.auditStatusCounts = statusCounts;
  progress.summary.lastUpdatedAt = new Date().toISOString();

  fs.writeFileSync(PROGRESS_PATH, JSON.stringify(progress, null, 2), "utf8");

  // Regenerate CSV
  const csvHeader = [
    "API_ID",
    "Batch_ID",
    "Priority_Tier",
    "Endpoint",
    "HTTP_Method",
    "Route_File",
    "Functional_Score",
    "Security_Score",
    "Database_Score",
    "Performance_Score",
    "Cache_Score",
    "Validation_Response_Score",
    "Resilience_Score",
    "Observability_Score",
    "Code_Quality_Score",
    "Runtime_Verification_Score",
    "Total_Score",
    "Final_Status",
  ].join(",");

  const csvRows = progress.handlers.map((h: any) => {
    const d = h.dimensions || {};
    return [
      h.apiId,
      h.batchId,
      h.priorityTier,
      `"${h.endpoint}"`,
      h.httpMethod,
      `"${h.routeFile}"`,
      d.functional ?? "",
      d.security ?? "",
      d.database ?? "",
      d.performance ?? "",
      d.cache ?? "",
      d.validationResponse ?? "",
      d.resilience ?? "",
      d.observability ?? "",
      h.codeQualityScore ?? "",
      h.runtimeVerificationScore ?? "",
      h.totalScore ?? "",
      h.status,
    ].join(",");
  });

  fs.writeFileSync(CSV_PATH, [csvHeader, ...csvRows].join("\n"), "utf8");

  console.log("Updated ledger. Status counts:", JSON.stringify(statusCounts));
}

main();
