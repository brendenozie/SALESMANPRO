/**
 * scripts/route-access/discover-routes.ts
 *
 * Phase 1 & Phase 6 CLI Tool:
 * Runs full AST discovery across Next.js App Router, Pages Router, API handlers,
 * and Server Actions, then emits:
 * - data/route-access/route-inventory.json
 * - data/route-access/edge-manifest.json
 * - docs/architecture/ROUTE_ACCESS_AUDIT.md
 */

import fs from "node:fs";
import path from "node:path";
import { discoverApplicationRoutes } from "../../lib/route-access/discovery";

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function main() {
  const rootDir = process.cwd();
  const start = Date.now();
  const { entries, summary } = discoverApplicationRoutes(rootDir);
  const elapsedMs = Date.now() - start;

  const dataDir = path.join(rootDir, "data", "route-access");
  const docsDir = path.join(rootDir, "docs", "architecture");
  ensureDir(dataDir);
  ensureDir(docsDir);

  // 1. Write complete JSON inventory
  const inventoryPath = path.join(dataDir, "route-inventory.json");
  fs.writeFileSync(
    inventoryPath,
    JSON.stringify(
      {
        version: "1.0.0",
        generatedAt: summary.scannedAt,
        totals: summary.totals,
        byClassification: summary.byClassification,
        byType: summary.byType,
        byRiskLevel: summary.byRiskLevel,
        entries,
      },
      null,
      2
    ),
    "utf8"
  );

  // 2. Write lightweight Edge manifest for quick inspection & middleware reference
  const edgeManifestPath = path.join(dataDir, "edge-manifest.json");
  fs.writeFileSync(
    edgeManifestPath,
    JSON.stringify(
      {
        generatedAt: summary.scannedAt,
        totals: summary.totals,
        criticalRouteIds: entries
          .filter((e) => e.isProtectedCritical)
          .map((e) => ({ routeId: e.routeId, pathPattern: e.pathPattern, httpMethod: e.httpMethod })),
      },
      null,
      2
    ),
    "utf8"
  );

  // 3. Write Phase 1 Comprehensive Audit Markdown Report
  const mdLines: string[] = [];
  mdLines.push("# SalesmanPro — Phase 1 Comprehensive Route & Access Control Audit");
  mdLines.push("");
  mdLines.push(`Generated at: \`${summary.scannedAt}\` (scan duration: ${elapsedMs}ms)`);
  mdLines.push("");
  mdLines.push("## 1. Executive Summary & Discovered Inventory Totals");
  mdLines.push("");
  mdLines.push("| Metric | Count |");
  mdLines.push("|---|---|");
  mdLines.push(`| Total Registered Route Entries (Pages + API Methods + Server Actions) | **${summary.totals.totalRoutes}** |`);
  mdLines.push(`| App Router Pages (\`app/**/page.*\`) | **${summary.totals.pages}** |`);
  mdLines.push(`| API Route Handler Files (\`app/**/route.*\`) | **${summary.totals.apiRouteFiles}** |`);
  mdLines.push(`| Individual HTTP Method Handlers (GET/POST/PUT/PATCH/DELETE/etc.) | **${summary.totals.apiMethodHandlers}** |`);
  mdLines.push(`| Server Action Files (\`"use server"\`) | **${summary.totals.serverActionFiles}** |`);
  mdLines.push(`| Exported Server Action Functions | **${summary.totals.serverActionHandlers}** |`);
  mdLines.push(`| App Router Layouts (\`app/**/layout.*\`) | **${summary.totals.layoutsCount}** |`);
  mdLines.push(`| Legacy Pages Router Files (\`pages/\`) | **${summary.totals.pagesRouterCount}** |`);
  mdLines.push(`| Critical Un-toggleable Infrastructure Routes | **${summary.protectionSummary.criticalProtectedCount}** |`);
  mdLines.push(`| Routes With Server or Middleware Protection | **${summary.protectionSummary.protectedCount}** |`);
  mdLines.push(`| Routes With Insufficient Protection Signals | **${summary.protectionSummary.insufficientProtectionCount}** |`);
  mdLines.push(`| Routes With Module Dependencies | **${summary.protectionSummary.withDependenciesCount}** |`);
  mdLines.push(`| Overlapping / Duplicate Route Policy Groups | **${summary.protectionSummary.duplicatePolicyGroupCount}** |`);
  mdLines.push("");

  mdLines.push("## 2. Route Classification Breakdown (10 Required Classes)");
  mdLines.push("");
  mdLines.push("| Classification | Count |");
  mdLines.push("|---|---|");
  for (const [cls, count] of Object.entries(summary.byClassification)) {
    mdLines.push(`| \`${cls}\` | ${count} |`);
  }
  mdLines.push("");

  mdLines.push("## 3. Risk Distribution");
  mdLines.push("");
  mdLines.push("| Risk Level | Count |");
  mdLines.push("|---|---|");
  for (const [risk, count] of Object.entries(summary.byRiskLevel)) {
    mdLines.push(`| \`${risk}\` | ${count} |`);
  }
  mdLines.push("");

  mdLines.push("## 4. Top Modules & Verticals");
  mdLines.push("");
  mdLines.push("### By Vertical");
  mdLines.push("| Vertical | Entries |");
  mdLines.push("|---|---|");
  for (const [v, count] of Object.entries(summary.byVertical).sort((a, b) => b[1] - a[1])) {
    mdLines.push(`| \`${v}\` | ${count} |`);
  }
  mdLines.push("");

  mdLines.push("### Top 25 Modules");
  mdLines.push("| Module | Entries |");
  mdLines.push("|---|---|");
  for (const [m, count] of Object.entries(summary.byModule).sort((a, b) => b[1] - a[1]).slice(0, 25)) {
    mdLines.push(`| \`${m}\` | ${count} |`);
  }
  mdLines.push("");

  mdLines.push("## 5. Critical Security Bypasses & Authorization Inconsistencies Identified");
  mdLines.push("");
  mdLines.push("1. **`lib/actions/kra-settings.ts` (`saveKraConfiguration`)**: Unauthenticated Server Action accepting arbitrary `companyId` with zero session or tenant check (Cross-Tenant IDOR).");
  mdLines.push("2. **`lib/orders/enrollement.ts` (`checkoutAndEnrollStudent`)**: Server Action trusting client-supplied `userId`, `studentId`, `consumerId`, and `companyId` without verifying NextAuth session.");
  mdLines.push("3. **`lib/pdf-editor/storage/access.ts` (`getPDFSessionIdentity` line 38)**: Treats `user.role === \"ADMIN\"` identically to `SUPER_ADMIN`, granting every store admin cross-tenant PDF listing/project privileges.");
  mdLines.push("4. **`middleware.ts` (lines 213-216)**: Accepts arbitrary `?token=` or `?auth_token=` query param without verifying token structure, allowing direct middleware bypass onto `/super-admin`, `/admin`, `/dashboards`.");
  mdLines.push("5. **`app/api/admin/db/backups/cron/route.ts` (line 46)**: Allows ordinary store `ADMIN` sessions (not only `SUPER_ADMIN`) to trigger platform-wide database backups.");
  mdLines.push("6. **`app/api/admin/dashboard/booking/[slug]/route.ts`**: Contains misplaced `\"use server\"` directive inside an API route handler and accepts `params.slug` without verifying `company.id === context.companyId`.");
  mdLines.push("7. **`app/clients/[slug]/layout.tsx` & `app/clients/layout.tsx`**: Zero server-side authentication checks on client/agent portals.");
  mdLines.push("8. **`app/doctor/layout.tsx` & `app/patient/layout.tsx`**: Checks session existence only without enforcing role boundaries; `/patient` is omitted from `middleware.ts` `OPERATOR_PREFIXES`.");
  mdLines.push("9. **`app/pos/kds/page.tsx` & `app/pos/cfd/page.tsx` & `app/school/*`**: Missing dedicated `app/pos/layout.tsx` and `app/school/layout.tsx` route-access enforcement.");
  mdLines.push("10. **`app/agent/[slug]/layout.tsx`**: Legacy broken `\"use client\"` async layout importing Prisma alongside 14 legacy `/agent/*` pages duplicating `/agents/*`.");
  mdLines.push("");

  mdLines.push("## 6. Automated Static Findings — Insufficient Protection Signals");
  mdLines.push("");
  mdLines.push(`Total flagged entries: **${summary.unprotectedFindings.length}** (first 60 shown below; full inventory in \`data/route-access/route-inventory.json\`).`);
  mdLines.push("");
  mdLines.push("| Route ID | Method | Source File | Issue | Severity |");
  mdLines.push("|---|---|---|---|---|");
  for (const item of summary.unprotectedFindings.slice(0, 60)) {
    mdLines.push(`| \`${item.routeId}\` | ${item.httpMethod} | \`${item.sourceFile}\` | ${item.issue} | ${item.severity} |`);
  }
  mdLines.push("");

  mdLines.push("## 7. Overlapping / Duplicate Route Groups");
  mdLines.push("");
  mdLines.push(`Total overlapping groups detected: **${summary.duplicateRouteGroups.length}** (first 30 shown below).`);
  mdLines.push("");
  mdLines.push("| Canonical Key | Variants |");
  mdLines.push("|---|---|");
  for (const grp of summary.duplicateRouteGroups.slice(0, 30)) {
    const variants = grp.routes.map((r) => `\`${r.pathPattern}\` (${r.reason})`).join("; ");
    mdLines.push(`| \`${grp.canonicalKey}\` | ${variants} |`);
  }
  mdLines.push("");

  const auditMdPath = path.join(docsDir, "ROUTE_ACCESS_AUDIT.md");
  fs.writeFileSync(auditMdPath, mdLines.join("\n"), "utf8");

  console.log(
    JSON.stringify(
      {
        status: "OK",
        elapsedMs,
        totals: summary.totals,
        protectionSummary: summary.protectionSummary,
        filesWritten: [
          "data/route-access/route-inventory.json",
          "data/route-access/edge-manifest.json",
          "docs/architecture/ROUTE_ACCESS_AUDIT.md",
        ],
      },
      null,
      2
    )
  );
}

main();
