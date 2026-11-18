import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const PROGRESS_PATH = path.join(ROOT, "API_AUDIT_PROGRESS.json");

interface Finding {
  routeFile: string;
  endpoint: string;
  category: string;
  priorityTier: string;
  methods: string[];
  line?: number;
  detail: string;
}

function main() {
  const progress = JSON.parse(fs.readFileSync(PROGRESS_PATH, "utf8"));
  const seenFiles = new Set<string>();
  const fileMeta = new Map<string, { endpoint: string; category: string; priorityTier: string; methods: string[] }>();

  for (const h of progress.handlers) {
    if (!seenFiles.has(h.routeFile)) {
      seenFiles.add(h.routeFile);
      fileMeta.set(h.routeFile, {
        endpoint: h.endpoint,
        category: h.category,
        priorityTier: h.priorityTier,
        methods: [],
      });
    }
    fileMeta.get(h.routeFile)!.methods.push(h.httpMethod);
  }

  const results = {
    totalFilesScanned: seenFiles.size,
    unauthenticatedAdminOrSuperAdmin: [] as Finding[],
    unauthenticatedFinancialOrOrders: [] as Finding[],
    bodyCompanyIdTrustRisk: [] as Finding[],
    errorMessageLeakage: [] as Finding[],
    unboundedFindMany: [] as Finding[],
    nPlusOneLoops: [] as Finding[],
    hardcodedAuthSecret: [] as Finding[],
    wildcardCorsFiles: 0,
    noRateLimitFiles: 0,
    withApiHandlerCount: 0,
    withApiHandlerAuthDisabled: [] as Finding[],
    withApiHandlerTenantDisabled: [] as Finding[],
  };

  for (const [relPath, meta] of fileMeta.entries()) {
    const absPath = path.join(ROOT, relPath);
    const content = fs.readFileSync(absPath, "utf8");
    const lines = content.split(/\r?\n/);

    const usesWithApiHandler = /\bwithApiHandler\b/.test(content);
    if (usesWithApiHandler) results.withApiHandlerCount++;

    const disablesAuth = /requireAuth\s*:\s*false/.test(content);
    const disablesTenant = /requireTenant\s*:\s*false/.test(content);

    if (usesWithApiHandler && disablesAuth) {
      results.withApiHandlerAuthDisabled.push({ routeFile: relPath, ...meta, detail: "withApiHandler with requireAuth: false" });
    }
    if (usesWithApiHandler && disablesTenant) {
      results.withApiHandlerTenantDisabled.push({ routeFile: relPath, ...meta, detail: "withApiHandler with requireTenant: false" });
    }

    const hasAnyAuth =
      (usesWithApiHandler && !disablesAuth) ||
      /\b(verifyAuth|getServerSession|getAuthSession|getToken|getCurrentUser|verifyBackupSecret|agentGuard|verifyAgent|requireSuperAdmin|resolveAIAuth|requireAdmin|requireCompanyAdmin|CRON_SECRET|x-cron-secret|createHmac|constructEvent|x-paystack-signature|stripe-signature|verifyMetaWebhookSignature)\b/.test(
        content,
      );

    if ((meta.category === "admin" || meta.category === "super-admin") && !hasAnyAuth) {
      results.unauthenticatedAdminOrSuperAdmin.push({
        routeFile: relPath,
        ...meta,
        detail: `Admin/Super-Admin route with no detected auth mechanism`,
      });
    }

    if (
      ["payments", "pay", "pay-links", "mpesa", "payment-settings", "orders", "pos", "credit", "subscriptions", "plans"].includes(meta.category) &&
      !hasAnyAuth
    ) {
      results.unauthenticatedFinancialOrOrders.push({
        routeFile: relPath,
        ...meta,
        detail: `Financial/Order/POS route with no detected auth mechanism`,
      });
    }

    if (
      usesWithApiHandler &&
      /(POST|PUT|PATCH)/.test(content) &&
      /\bcompanyId\b/.test(content) &&
      !/context\.companyId/.test(content) &&
      !/resolveAuthorizedCompany/.test(content)
    ) {
      const idx = lines.findIndex((l) => /\bcompanyId\b/.test(l) && /(body|json|data)/.test(l));
      results.bodyCompanyIdTrustRisk.push({
        routeFile: relPath,
        ...meta,
        line: idx >= 0 ? idx + 1 : undefined,
        detail: "Uses withApiHandler mutation without reading context.companyId; potential body.companyId trust",
      });
    }

    if (/NextResponse\.json\([^)]*(?:err|error|e)\.message/.test(content) || /formatResponse\([^)]*(?:err|error|e)\.message/.test(content)) {
      const idx = lines.findIndex((l) => /(?:err|error|e)\.message/.test(l) && /(NextResponse|formatResponse)/.test(l));
      results.errorMessageLeakage.push({
        routeFile: relPath,
        ...meta,
        line: idx >= 0 ? idx + 1 : undefined,
        detail: "Returns raw exception .message to client",
      });
    }

    if (/\.findMany\s*\(/.test(content) && !/\btake\s*:/.test(content)) {
      const idx = lines.findIndex((l) => /\.findMany\s*\(/.test(l));
      results.unboundedFindMany.push({
        routeFile: relPath,
        ...meta,
        line: idx >= 0 ? idx + 1 : undefined,
        detail: "prisma.*.findMany() without take: limit",
      });
    }

    if (/for\s*\([^)]*\)\s*\{[^}]*await\s+(?:prisma|prismadb)\./s.test(content)) {
      const idx = lines.findIndex((l) => /\bfor\s*\(/.test(l));
      results.nPlusOneLoops.push({
        routeFile: relPath,
        ...meta,
        line: idx >= 0 ? idx + 1 : undefined,
        detail: "Sequential await prisma.* inside for-loop",
      });
    }

    if (/default-salesmanpro-auth-secret-32-chars-min/.test(content)) {
      results.hardcodedAuthSecret.push({
        routeFile: relPath,
        ...meta,
        detail: "Hardcoded fallback JWT secret",
      });
    }

      if (/Access-Control-Allow-Origin["']?\s*:\s*["']\*/.test(content) || /apiResponse/.test(content)) {
        results.wildcardCorsFiles++;
      }

      if (!usesWithApiHandler && !/\brateLimit(Async)?\b/.test(content)) {
        results.noRateLimitFiles++;
      }
    }

    const summary = {
      totalFilesScanned: results.totalFilesScanned,
      withApiHandlerCount: results.withApiHandlerCount,
      withApiHandlerAuthDisabledCount: results.withApiHandlerAuthDisabled.length,
      withApiHandlerTenantDisabledCount: results.withApiHandlerTenantDisabled.length,
      unauthenticatedAdminOrSuperAdminCount: results.unauthenticatedAdminOrSuperAdmin.length,
      unauthenticatedFinancialOrOrdersCount: results.unauthenticatedFinancialOrOrders.length,
      bodyCompanyIdTrustRiskCount: results.bodyCompanyIdTrustRisk.length,
      errorMessageLeakageCount: results.errorMessageLeakage.length,
      unboundedFindManyCount: results.unboundedFindMany.length,
      nPlusOneLoopsCount: results.nPlusOneLoops.length,
      hardcodedAuthSecretCount: results.hardcodedAuthSecret.length,
      wildcardCorsFiles: results.wildcardCorsFiles,
      noRateLimitFiles: results.noRateLimitFiles,
    };

    fs.writeFileSync(
      path.join(ROOT, "scratch/deep-static-audit-results.json"),
      JSON.stringify({ summary, results }, null, 2),
      "utf8",
    );

    console.log(JSON.stringify(summary, null, 2));
  }

  main();
