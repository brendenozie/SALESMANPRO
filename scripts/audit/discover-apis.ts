import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import ts from "typescript";

const ROOT = path.resolve(__dirname, "../..");
const APP_DIR = path.join(ROOT, "app");

const HTTP_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

interface MethodRecord {
  apiId: string;
  routeFile: string;
  endpoint: string;
  httpMethod: string;
  category: string;
  priorityTier: "P0" | "P1" | "P2" | "P3";
  batchId: string;
  accessLevel: string;
  authMechanisms: string[];
  authorizationSignals: string[];
  prismaModels: string[];
  prismaOps: string[];
  externalDependencies: string[];
  cacheSignals: string[];
  rateLimitSignals: string[];
  validationSignals: string[];
  observabilitySignals: string[];
  staticFlags: string[];
  lineCount: number;
  codeInspected: boolean;
  securityTested: boolean;
  functionalTested: boolean;
  performanceTested: boolean;
  codeQualityScore: number | null;
  runtimeVerificationScore: number | null;
  totalScore: number | null;
  status: "NOT VERIFIED" | "IN PROGRESS" | "PASS" | "PASS WITH WARNINGS" | "FAIL" | "BLOCKED";
  notes: string;
  dimensions?: Record<string, number>;
}

function findRouteFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findRouteFiles(full));
    } else if (/^route\.(ts|js|tsx|jsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

function fileToEndpoint(relPath: string): string {
  // e.g. app/api/orders/[id]/route.ts -> /api/orders/[id]
  const norm = relPath.replace(/\\/g, "/");
  const withoutApp = norm.replace(/^app/, "");
  const withoutRoute = withoutApp.replace(/\/route\.(ts|js|tsx|jsx)$/, "");
  return withoutRoute || "/";
}

function getCategory(endpoint: string): string {
  const parts = endpoint.split("/").filter(Boolean);
  if (parts[0] === "api" && parts.length > 1) {
    return parts[1];
  }
  return parts[0] || "root";
}

const P0_CATEGORIES = new Set([
  "auth",
  "register",
  "access",
  "payments",
  "pay",
  "pay-links",
  "mpesa",
  "payment-settings",
  "webhooks",
  "subscriptions",
  "plans",
  "credit",
  "orders",
  "pos",
  "stores",
  "companies",
  "super-admin",
  "admin",
]);

const P1_CATEGORIES = new Set([
  "listings",
  "stock-transfer",
  "clients",
  "user",
  "get-user",
  "post-update-user",
  "me",
  "ghuba",
  "services",
  "properties",
  "school",
  "teacher",
  "student",
  "parent",
  "doctor",
  "patient",
  "rider",
  "driver",
  "logistics",
  "custom-domain",
  "upload-url",
  "media",
]);

const P2_CATEGORIES = new Set([
  "ai",
  "analytics",
  "ads",
  "marketing",
  "social",
  "content",
  "documents",
  "pdf",
  "website-builder",
  "site",
  "site-categories",
  "shop",
  "search",
  "seo",
  "notifications",
  "post-email",
  "post-notification",
  "whatsapp",
  "chat",
  "conversations",
  "support",
  "loyalty",
  "events",
  "events-attendees",
  "fitness",
  "learning",
  "lms",
  "training",
  "attendance",
  "member",
]);

function getPriorityTier(category: string): "P0" | "P1" | "P2" | "P3" {
  if (P0_CATEGORIES.has(category)) return "P0";
  if (P1_CATEGORIES.has(category)) return "P1";
  if (P2_CATEGORIES.has(category)) return "P2";
  return "P3";
}

function extractExportedMethods(sourceText: string, filePath: string): string[] {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);
  const methods = new Set<string>();

  for (const stmt of sf.statements) {
    const isExported =
      ts.canHaveModifiers(stmt) &&
      ts.getModifiers(stmt)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

    if (isExported) {
      if (ts.isFunctionDeclaration(stmt) && stmt.name && HTTP_METHODS.has(stmt.name.text)) {
        methods.add(stmt.name.text);
      } else if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && HTTP_METHODS.has(decl.name.text)) {
            methods.add(decl.name.text);
          }
        }
      }
    }

    if (ts.isExportDeclaration(stmt) && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
      for (const spec of stmt.exportClause.elements) {
        const name = spec.name.text;
        if (HTTP_METHODS.has(name)) {
          methods.add(name);
        }
      }
    }
  }

  return Array.from(methods);
}

function uniq(arr: string[]): string[] {
  return Array.from(new Set(arr)).sort();
}

function analyzeFile(sourceText: string, endpoint: string, category: string) {
  const authMechanisms: string[] = [];
  const hasWithApiHandler = /\bwithApiHandler\b/.test(sourceText);
  const disablesAuth = /requireAuth\s*:\s*false/.test(sourceText);
  if (hasWithApiHandler && !disablesAuth) authMechanisms.push("withApiHandler(auth)");
  if (/\bverifyAuth\b/.test(sourceText)) authMechanisms.push("verifyAuth");
  if (/\bgetServerSession\b/.test(sourceText)) authMechanisms.push("getServerSession");
  if (/\bgetToken\b/.test(sourceText)) authMechanisms.push("getToken");
  if (/\bgetCurrentUser\b/.test(sourceText)) authMechanisms.push("getCurrentUser");
  if (/\bverifyBackupSecret\b/.test(sourceText)) authMechanisms.push("verifyBackupSecret");
  if (/CRON_SECRET|x-cron-secret/i.test(sourceText)) authMechanisms.push("cronSecret");
  if (/x-api-key|apiKey/i.test(sourceText)) authMechanisms.push("apiKey");
  if (/createHmac|constructEvent|x-paystack-signature|stripe-signature/i.test(sourceText))
    authMechanisms.push("webhookSignature");
  if (/agentGuard|verifyAgent/i.test(sourceText)) authMechanisms.push("agentGuard");

  const authorizationSignals: string[] = [];
  if (hasWithApiHandler && !/requireTenant\s*:\s*false/.test(sourceText) && endpoint.startsWith("/api/admin")) {
    authorizationSignals.push("withApiHandler(tenant)");
  }
  if (/tenantScope|assertTenant|resolveTenant|resolveAuthorizedCompany/i.test(sourceText)) authorizationSignals.push("tenantScope");
  if (/companyAccess|verifyCompanyAccess/i.test(sourceText)) authorizationSignals.push("companyAccess");
  if (/canAccessDashboard/i.test(sourceText)) authorizationSignals.push("canAccessDashboard");
  if (/SUPER_ADMIN|superAdmin/i.test(sourceText)) authorizationSignals.push("superAdminCheck");
  if (/\.role\b|userRole|isAdmin|allowedRoles/i.test(sourceText)) authorizationSignals.push("roleCheck");
  if (/ownerId|userId\s*===|createdBy/i.test(sourceText)) authorizationSignals.push("ownershipCheck");

  const prismaModels: string[] = [];
  const prismaOps: string[] = [];
  const prismaRegex = /\b(?:prisma|prismadb|tx)\.([a-zA-Z0-9_]+)\.(findMany|findFirst|findUnique|create|createMany|update|updateMany|upsert|delete|deleteMany|count|aggregate|groupBy)\b/g;
  let m: RegExpExecArray | null;
  while ((m = prismaRegex.exec(sourceText)) !== null) {
    prismaModels.push(m[1]);
    prismaOps.push(`${m[1]}.${m[2]}`);
  }
  if (/\$transaction/.test(sourceText)) prismaOps.push("$transaction");

  const externalDependencies: string[] = [];
  if (/stripe/i.test(sourceText)) externalDependencies.push("Stripe");
  if (/paystack/i.test(sourceText)) externalDependencies.push("Paystack");
  if (/mpesa|daraja|safaricom/i.test(sourceText)) externalDependencies.push("M-Pesa");
  if (/paypal/i.test(sourceText)) externalDependencies.push("PayPal");
  if (/openai|@ai-sdk|groq/i.test(sourceText)) externalDependencies.push("AI/LLM");
  if (/cloudinary/i.test(sourceText)) externalDependencies.push("Cloudinary");
  if (/@aws-sdk|S3Client|PutObjectCommand/i.test(sourceText)) externalDependencies.push("S3/R2");
  if (/nodemailer|resend|sendEmail/i.test(sourceText)) externalDependencies.push("Email");
  if (/whatsapp|meta/i.test(sourceText)) externalDependencies.push("WhatsApp/Meta");
  if (/bullmq|Queue\(/i.test(sourceText)) externalDependencies.push("BullMQ");
  if (/\bfetch\s*\(/.test(sourceText)) externalDependencies.push("HTTP_fetch");

  const cacheSignals: string[] = [];
  if (/cacheGet|cacheSet|cacheDel|invalidateCache/i.test(sourceText)) cacheSignals.push("lib/cache");
  if (/redisConnection|redis\./i.test(sourceText)) cacheSignals.push("Redis");
  if (/unstable_cache/.test(sourceText)) cacheSignals.push("unstable_cache");
  if (/revalidatePath|revalidateTag/.test(sourceText)) cacheSignals.push("NextRevalidate");
  if (/Cache-Control/i.test(sourceText)) cacheSignals.push("Cache-Control");

  const rateLimitSignals: string[] = [];
  if (hasWithApiHandler && !/requireRateLimit\s*:\s*false/.test(sourceText)) {
    rateLimitSignals.push("withApiHandler(rateLimit)");
  }
  if (/rateLimitAsync/.test(sourceText)) rateLimitSignals.push("rateLimitAsync");
  else if (/\brateLimit\b/.test(sourceText)) rateLimitSignals.push("rateLimit");

  const validationSignals: string[] = [];
  if (/\bz\.|zod|safeParse\b/.test(sourceText)) validationSignals.push("Zod");
  if (/ObjectId\.isValid|isValidObjectId|\/\[0-9a-fA-F\]\{24\}\//.test(sourceText))
    validationSignals.push("ObjectIdCheck");

  const observabilitySignals: string[] = [];
  if (/Sentry/i.test(sourceText)) observabilitySignals.push("Sentry");
  if (/x-request-id/i.test(sourceText)) observabilitySignals.push("requestId");
  if (/console\.error/.test(sourceText)) observabilitySignals.push("console.error");

  let accessLevel = "authenticated";
  if (category === "webhooks" || endpoint.includes("webhook")) accessLevel = "webhook";
  else if (category === "cron" || endpoint.includes("/cron/")) accessLevel = "cron";
  else if (category === "super-admin") accessLevel = "super-admin";
  else if (category === "admin") accessLevel = "admin";
  else if (category === "public" || category === "health" || endpoint.includes("/public/")) accessLevel = "public";
  else if (authMechanisms.length === 0) accessLevel = "unclassified_or_public";

  const staticFlags: string[] = [];
  if (authMechanisms.length === 0 && accessLevel !== "public") {
    staticFlags.push("NO_AUTH_DETECTED");
  }
  if (/\.findMany\s*\(/.test(sourceText) && !/\btake\s*:/.test(sourceText)) {
    staticFlags.push("UNBOUNDED_FINDMANY_RISK");
  }
  if (/for\s*\([^)]*\)\s*\{[^}]*await\s+(?:prisma|prismadb)\./s.test(sourceText)) {
    staticFlags.push("POTENTIAL_N_PLUS_1_LOOP");
  }
  if (!/\btry\s*\{/.test(sourceText) && !hasWithApiHandler) {
    staticFlags.push("NO_TRY_CATCH");
  }
  if (rateLimitSignals.length === 0) {
    staticFlags.push("NO_RATE_LIMIT");
  }
  if (validationSignals.length === 0 && /(POST|PUT|PATCH)/.test(sourceText)) {
    staticFlags.push("NO_SCHEMA_VALIDATION_DETECTED");
  }
  if (/Access-Control-Allow-Origin["']?\s*:\s*["']\*/.test(sourceText) || /apiResponse/.test(sourceText) || hasWithApiHandler) {
    staticFlags.push("WILDCARD_CORS");
  }
  if (
    hasWithApiHandler &&
    /(POST|PUT|PATCH)/.test(sourceText) &&
    /\bcompanyId\b/.test(sourceText) &&
    !/context\.companyId/.test(sourceText)
  ) {
    staticFlags.push("BODY_COMPANY_ID_TRUST_RISK");
  }

  return {
    accessLevel,
    authMechanisms: uniq(authMechanisms),
    authorizationSignals: uniq(authorizationSignals),
    prismaModels: uniq(prismaModels),
    prismaOps: uniq(prismaOps),
    externalDependencies: uniq(externalDependencies),
    cacheSignals: uniq(cacheSignals),
    rateLimitSignals: uniq(rateLimitSignals),
    validationSignals: uniq(validationSignals),
    observabilitySignals: uniq(observabilitySignals),
    staticFlags: uniq(staticFlags),
  };
}

/**
 * Reads the ledger so that what was already assessed keeps its id, scores and status. Routes that are
 * gone are dropped, and new ones are added as NOT VERIFIED. `--reset` starts again from nothing.
 */
function readLedger(): { summary: any; batches: any[]; handlers: MethodRecord[] } {
  const file = path.join(ROOT, "API_AUDIT_PROGRESS.json");
  if (process.argv.includes("--reset") || !fs.existsSync(file)) return { summary: {}, batches: [], handlers: [] };
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function main() {
  const gitCommit = execSync("git rev-parse --short HEAD", { cwd: ROOT }).toString().trim();
  const discoveredAt = new Date().toISOString();
  const routeFiles = findRouteFiles(APP_DIR);

  const fileEntries = routeFiles.map((absPath) => {
    const relPath = path.relative(ROOT, absPath).replace(/\\/g, "/");
    const sourceText = fs.readFileSync(absPath, "utf8");
    const lineCount = sourceText.split(/\r?\n/).length;
    const endpoint = fileToEndpoint(relPath);
    const category = getCategory(endpoint);
    const priorityTier = getPriorityTier(category);
    const methods = extractExportedMethods(sourceText, absPath);
    const analysis = analyzeFile(sourceText, endpoint, category);
    return {
      relPath,
      endpoint,
      category,
      priorityTier,
      methods: methods.length > 0 ? methods : ["UNKNOWN"],
      lineCount,
      ...analysis,
    };
  });

  // Sort by priorityTier (P0 -> P3), then category, then endpoint
  const tierOrder = { P0: 0, P1: 1, P2: 2, P3: 3 };
  fileEntries.sort((a, b) => {
    if (tierOrder[a.priorityTier] !== tierOrder[b.priorityTier]) {
      return tierOrder[a.priorityTier] - tierOrder[b.priorityTier];
    }
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    return a.endpoint.localeCompare(b.endpoint);
  });

  // Assign batches: 10 files per batch for P0, 15 files per batch for P1-P3
  const ledger = readLedger();
  const onDisk = new Set(fileEntries.flatMap((f) => f.methods.map((m) => `${f.relPath} ${m}`)));
  const kept = ledger.handlers.filter((h) => onDisk.has(`${h.routeFile} ${h.httpMethod}`));
  const keptKeys = new Set(kept.map((h) => `${h.routeFile} ${h.httpMethod}`));
  const knownFiles = new Map(kept.map((h) => [h.routeFile, h]));
  const numbers = (ids: string[]) => ids.map((id) => Number(id.split("-")[1])).reduce((a, b) => Math.max(a, b), 0);

  let batchNum = numbers(ledger.batches.map((b) => b.batchId)) + 1;
  let currentBatchFiles = 0;
  let currentTier = fileEntries.find((f) => !knownFiles.has(f.relPath))?.priorityTier || "P0";
  const batches: Record<string, { batchId: string; priorityTier: string; categories: string[]; routeFiles: string[]; handlerCount: number }> = {};

  for (const batch of ledger.batches) {
    const routeFiles = batch.routeFiles.filter((f: string) => knownFiles.has(f));
    const handlerCount = kept.filter((h) => h.batchId === batch.batchId).length;
    if (handlerCount > 0) batches[batch.batchId] = { ...batch, routeFiles, handlerCount };
  }

  const handlers: MethodRecord[] = [...kept];
  let routeCounter = numbers(ledger.handlers.map((h) => h.apiId)) + 1;

  for (const file of fileEntries) {
    const known = knownFiles.get(file.relPath);
    const newMethods = file.methods.filter((m) => !keptKeys.has(`${file.relPath} ${m}`));
    if (newMethods.length === 0) continue;

    const maxPerBatch = file.priorityTier === "P0" ? 10 : 15;
    if (!known && (currentBatchFiles >= maxPerBatch || file.priorityTier !== currentTier)) {
      batchNum++;
      currentBatchFiles = 0;
      currentTier = file.priorityTier;
    }
    const batchId = known?.batchId ?? `BATCH-${String(batchNum).padStart(3, "0")}`;
    if (!known) currentBatchFiles++;

    if (!batches[batchId]) {
      batches[batchId] = {
        batchId,
        priorityTier: file.priorityTier,
        categories: [],
        routeFiles: [],
        handlerCount: 0,
      };
    }
    if (!batches[batchId].categories.includes(file.category)) {
      batches[batchId].categories.push(file.category);
    }
    if (!known) batches[batchId].routeFiles.push(file.relPath);

    const baseId = known?.apiId.split("-").slice(0, 2).join("-") ?? `API-${String(routeCounter++).padStart(4, "0")}`;

    for (const method of newMethods) {
      batches[batchId].handlerCount++;
      handlers.push({
        apiId: `${baseId}-${method}`,
        routeFile: file.relPath,
        endpoint: file.endpoint,
        httpMethod: method,
        category: file.category,
        priorityTier: file.priorityTier,
        batchId,
        accessLevel: file.accessLevel,
        authMechanisms: file.authMechanisms,
        authorizationSignals: file.authorizationSignals,
        prismaModels: file.prismaModels,
        prismaOps: file.prismaOps,
        externalDependencies: file.externalDependencies,
        cacheSignals: file.cacheSignals,
        rateLimitSignals: file.rateLimitSignals,
        validationSignals: file.validationSignals,
        observabilitySignals: file.observabilitySignals,
        staticFlags: file.staticFlags,
        lineCount: file.lineCount,
        codeInspected: false,
        securityTested: false,
        functionalTested: false,
        performanceTested: false,
        codeQualityScore: null,
        runtimeVerificationScore: null,
        totalScore: null,
        status: "NOT VERIFIED",
        notes: "",
      });
    }
  }

  // Summary metrics
  const summary = {
    gitCommit,
    discoveredAt,
    totalRouteFiles: fileEntries.length,
    totalHandlers: handlers.length,
    totalBatches: Object.keys(batches).length,
    byPriorityTier: {
      P0: handlers.filter((h) => h.priorityTier === "P0").length,
      P1: handlers.filter((h) => h.priorityTier === "P1").length,
      P2: handlers.filter((h) => h.priorityTier === "P2").length,
      P3: handlers.filter((h) => h.priorityTier === "P3").length,
    },
    byMethod: handlers.reduce<Record<string, number>>((acc, h) => {
      acc[h.httpMethod] = (acc[h.httpMethod] || 0) + 1;
      return acc;
    }, {}),
    byAccessLevel: handlers.reduce<Record<string, number>>((acc, h) => {
      acc[h.accessLevel] = (acc[h.accessLevel] || 0) + 1;
      return acc;
    }, {}),
    withPrismaAccess: fileEntries.filter((f) => f.prismaModels.length > 0).length,
    withExternalDeps: fileEntries.filter((f) => f.externalDependencies.length > 0).length,
    withCacheSignals: fileEntries.filter((f) => f.cacheSignals.length > 0).length,
    withRateLimit: fileEntries.filter((f) => f.rateLimitSignals.length > 0).length,
    auditStatusCounts: Object.fromEntries(
      ["NOT VERIFIED", "IN PROGRESS", "PASS", "PASS WITH WARNINGS", "FAIL", "BLOCKED"].map((status) => [
        status,
        handlers.filter((h) => h.status === status).length,
      ]),
    ),
    // When a verdict was last recorded (record-batch.ts), not when routes were last listed.
    lastUpdatedAt: ledger.summary.lastUpdatedAt,
  };

  // 1. Write API_AUDIT_PROGRESS.json
  const progressPayload = {
    summary,
    batches: Object.values(batches),
    handlers,
  };
  fs.writeFileSync(
    path.join(ROOT, "API_AUDIT_PROGRESS.json"),
    JSON.stringify(progressPayload, null, 2),
    "utf8",
  );

  // 2. Write API_INDIVIDUAL_SCORECARD.csv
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

  const csvRows = handlers.map((h) =>
    [
      h.apiId,
      h.batchId,
      h.priorityTier,
      `"${h.endpoint}"`,
      h.httpMethod,
      `"${h.routeFile}"`,
      h.dimensions?.functional ?? "",
      h.dimensions?.security ?? "",
      h.dimensions?.database ?? "",
      h.dimensions?.performance ?? "",
      h.dimensions?.cache ?? "",
      h.dimensions?.validationResponse ?? "",
      h.dimensions?.resilience ?? "",
      h.dimensions?.observability ?? "",
      h.codeQualityScore ?? "",
      h.runtimeVerificationScore ?? "",
      h.totalScore ?? "",
      h.status,
    ].join(","),
  );
  fs.writeFileSync(
    path.join(ROOT, "API_INDIVIDUAL_SCORECARD.csv"),
    [csvHeader, ...csvRows].join("\n"),
    "utf8",
  );

  // 3. Write API_AUDIT_INVENTORY.md
  const catCounts = fileEntries.reduce<Record<string, { files: number; handlers: number; tier: string }>>((acc, f) => {
    if (!acc[f.category]) acc[f.category] = { files: 0, handlers: 0, tier: f.priorityTier };
    acc[f.category].files++;
    acc[f.category].handlers += f.methods.length;
    return acc;
  }, {});

  const flagCounts = fileEntries.reduce<Record<string, number>>((acc, f) => {
    for (const fl of f.staticFlags) acc[fl] = (acc[fl] || 0) + 1;
    return acc;
  }, {});

  const mdLines: string[] = [
    `# API Audit Inventory`,
    ``,
    `- **Git Commit**: \`${gitCommit}\``,
    `- **Discovered At**: \`${discoveredAt}\``,
    `- **Total Route Files**: **${summary.totalRouteFiles}**`,
    `- **Total HTTP Method Handlers (Audit Denominator)**: **${summary.totalHandlers}**`,
    `- **Total Audit Batches**: **${summary.totalBatches}**`,
    ``,
    `## Denominator Breakdown`,
    ``,
    `### By HTTP Method`,
    `| Method | Handler Count |`,
    `|---|---:|`,
    ...Object.entries(summary.byMethod)
      .sort((a, b) => b[1] - a[1])
      .map(([m, c]) => `| ${m} | ${c} |`),
    ``,
    `### By Priority Tier`,
    `| Tier | Handler Count |`,
    `|---|---:|`,
    `| P0 (Critical Security & Financial) | ${summary.byPriorityTier.P0} |`,
    `| P1 (Core Multi-Tenant Operations) | ${summary.byPriorityTier.P1} |`,
    `| P2 (Platform & Verticals) | ${summary.byPriorityTier.P2} |`,
    `| P3 (System, Cron & Utilities) | ${summary.byPriorityTier.P3} |`,
    ``,
    `### By Access Level (Static Initial Classification)`,
    `| Access Level | Handler Count |`,
    `|---|---:|`,
    ...Object.entries(summary.byAccessLevel)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `| ${k} | ${v} |`),
    ``,
    `### Infrastructure Signals (Route Files)`,
    `- **Routes accessing Prisma/MongoDB**: ${summary.withPrismaAccess} / ${summary.totalRouteFiles}`,
    `- **Routes with external dependencies**: ${summary.withExternalDeps} / ${summary.totalRouteFiles}`,
    `- **Routes with cache signals**: ${summary.withCacheSignals} / ${summary.totalRouteFiles}`,
    `- **Routes with rate-limiting signals**: ${summary.withRateLimit} / ${summary.totalRouteFiles}`,
    ``,
    `### Static Risk Flags (Initial Automated Triage — Requires Batch Verification)`,
    `| Static Flag | Route Files Flagged |`,
    `|---|---:|`,
    ...Object.entries(flagCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `| \`${k}\` | ${v} |`),
    ``,
    `## Category Breakdown`,
    `| Category | Priority | Route Files | HTTP Handlers |`,
    `|---|---|---:|---:|`,
    ...Object.entries(catCounts)
      .sort((a, b) => b[1].handlers - a[1].handlers)
      .map(([cat, info]) => `| ${cat} | ${info.tier} | ${info.files} | ${info.handlers} |`),
    ``,
    `## Complete Handler Inventory`,
    ``,
    `| API ID | Batch | Tier | Endpoint | Method | Access | Auth | DB Models | Static Flags | Status |`,
    `|---|---|---|---|---|---|---|---|---|---|`,
    ...handlers.map(
      (h) =>
        `| ${h.apiId} | ${h.batchId} | ${h.priorityTier} | \`${h.endpoint}\` | ${h.httpMethod} | ${h.accessLevel} | ${h.authMechanisms.join(", ") || "None"} | ${h.prismaModels.slice(0, 4).join(", ")}${h.prismaModels.length > 4 ? "…" : ""} | ${h.staticFlags.join(", ") || "—"} | ${h.status} |`,
    ),
    ``,
  ];

  fs.writeFileSync(path.join(ROOT, "API_AUDIT_INVENTORY.md"), mdLines.join("\n"), "utf8");

  console.log(JSON.stringify(summary, null, 2));
}

main();
