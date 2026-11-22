/**
 * scripts/reconcile-store-website-sync.ts
 *
 * Safe, idempotent, dry-run-by-default data reconciliation tool for existing stores
 * whose Company record and Website.publishedConfig diverged prior to the unified
 * Store-Website Synchronization Engine.
 *
 * Usage:
 *   Dry-run (default, read-only):
 *     npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json scripts/reconcile-store-website-sync.ts
 *   Apply safe deterministic updates (writes JSON backup first):
 *     npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json scripts/reconcile-store-website-sync.ts --apply
 */

import fs from "fs";
import path from "path";
import prisma from "@/server/db/prismadb";
import { CompiledWebsiteConfigSchema } from "@/types/website-builder";
import {
  extractStoreSyncPatchFromWebsiteConfig,
  syncWebsiteConfigToCompany,
  syncCompanyToWebsiteConfig,
} from "@/lib/website-builder/store-website-sync";

export type ReconciliationDecision =
  | "IN_SYNC"
  | "SYNC_WEBSITE_TO_COMPANY"
  | "SYNC_COMPANY_TO_WEBSITE"
  | "CONFLICT_MANUAL_REVIEW"
  | "SKIPPED_NO_WEBSITE";

export interface ReconciliationItemReport {
  companyId: string;
  slug: string;
  name: string;
  decision: ReconciliationDecision;
  diffs: string[];
  companyUpdatedAt?: string | null;
  websitePublishedAt?: string | null;
  reason: string;
}

/**
 * Pure classification logic so reconciliation decisions can be deterministically unit-tested.
 */
export function classifyStoreWebsiteDivergence(
  company: any,
  website: any
): ReconciliationItemReport {
  const base = {
    companyId: company.id,
    slug: company.slug,
    name: company.name,
    companyUpdatedAt: company.updatedAt ? new Date(company.updatedAt).toISOString() : null,
    websitePublishedAt: website?.publishedAt ? new Date(website.publishedAt).toISOString() : null,
  };

  if (!website || !website.publishedConfig) {
    return {
      ...base,
      decision: "SKIPPED_NO_WEBSITE",
      diffs: [],
      reason: "Store has no published Website record yet.",
    };
  }

  let parsedConfig: any;
  try {
    parsedConfig = CompiledWebsiteConfigSchema.parse(website.publishedConfig);
  } catch {
    return {
      ...base,
      decision: "CONFLICT_MANUAL_REVIEW",
      diffs: ["invalid_published_config"],
      reason: "Website.publishedConfig failed schema validation; flagged for manual review.",
    };
  }

  const patch = extractStoreSyncPatchFromWebsiteConfig(parsedConfig, company);
  const diffs: string[] = [];

  if (patch.companyFields.name && patch.companyFields.name !== company.name) {
    diffs.push(`name: company="${company.name}" vs website="${patch.companyFields.name}"`);
  }
  if (patch.companyFields.logoUrl && patch.companyFields.logoUrl !== company.logoUrl) {
    diffs.push(`logoUrl: company="${company.logoUrl || ""}" vs website="${patch.companyFields.logoUrl}"`);
  }
  if (patch.companyFields.tagline && patch.companyFields.tagline !== company.tagline) {
    diffs.push(`tagline differs`);
  }
  if (patch.companyFields.description && patch.companyFields.description !== company.description) {
    diffs.push(`description differs`);
  }
  if (patch.companyFields.contactPhone && patch.companyFields.contactPhone !== company.contactPhone) {
    diffs.push(`contactPhone differs`);
  }
  if (patch.companyFields.contactEmail && patch.companyFields.contactEmail !== company.contactEmail) {
    diffs.push(`contactEmail differs`);
  }
  if (patch.companyFields.address && patch.companyFields.address !== company.address) {
    diffs.push(`address differs`);
  }
  if (patch.heroSlides && patch.heroSlides.length > 0) {
    const dbFirst = company.heroSlides?.[0];
    const webFirst = patch.heroSlides[0];
    if (
      !dbFirst ||
      (webFirst.headline && webFirst.headline !== dbFirst.headline) ||
      (webFirst.imageUrl && webFirst.imageUrl !== dbFirst.imageUrl) ||
      (webFirst.ctaText && webFirst.ctaText !== dbFirst.ctaText)
    ) {
      diffs.push(`heroSlides[0] differs`);
    }
  }

  if (diffs.length === 0) {
    return {
      ...base,
      decision: "IN_SYNC",
      diffs: [],
      reason: "Company and Website.publishedConfig are already synchronized.",
    };
  }

  const companyTs = company.updatedAt ? new Date(company.updatedAt).getTime() : 0;
  const webTs = website.publishedAt
    ? new Date(website.publishedAt).getTime()
    : website.updatedAt
    ? new Date(website.updatedAt).getTime()
    : 0;

  // Require at least a 60-second clear precedence window to auto-decide; otherwise flag conflict
  const AMBIGUITY_WINDOW_MS = 60_000;
  if (webTs > companyTs + AMBIGUITY_WINDOW_MS) {
    return {
      ...base,
      decision: "SYNC_WEBSITE_TO_COMPANY",
      diffs,
      reason: "Website was published strictly more recently than Company was updated.",
    };
  }
  if (companyTs > webTs + AMBIGUITY_WINDOW_MS) {
    return {
      ...base,
      decision: "SYNC_COMPANY_TO_WEBSITE",
      diffs,
      reason: "Company was updated strictly more recently than Website was published.",
    };
  }

  return {
    ...base,
    decision: "CONFLICT_MANUAL_REVIEW",
    diffs,
    reason: "Timestamps are within 60s ambiguity window; flagged for manual review rather than guessing.",
  };
}

async function run() {
  const applyMode = process.argv.includes("--apply");
  console.log(`\n=== Store <-> Website Reconciliation (${applyMode ? "APPLY MODE" : "DRY RUN"}) ===\n`);

  const companies = await prisma.company.findMany({
    where: { deletedAt: null },
    include: {
      heroSlides: { orderBy: { order: "asc" } },
      CoreValues: true,
      faqs: { orderBy: { order: "asc" } },
      testimonials: { orderBy: { order: "asc" } },
      promotions: true,
      SEO: true,
      website: true,
    },
  });

  const reports: ReconciliationItemReport[] = [];
  const backupRecords: any[] = [];

  for (const company of companies) {
    const report = classifyStoreWebsiteDivergence(company, company.website);
    reports.push(report);

    if (applyMode && (report.decision === "SYNC_WEBSITE_TO_COMPANY" || report.decision === "SYNC_COMPANY_TO_WEBSITE")) {
      backupRecords.push({
        companyId: company.id,
        slug: company.slug,
        decision: report.decision,
        beforeCompany: {
          name: company.name,
          logoUrl: company.logoUrl,
          tagline: company.tagline,
          description: company.description,
          contactPhone: company.contactPhone,
          contactEmail: company.contactEmail,
          address: company.address,
          themeSettings: company.themeSettings,
          heroSlides: company.heroSlides,
        },
        beforeWebsitePublishedConfig: company.website?.publishedConfig,
      });
    }
  }

  if (applyMode && backupRecords.length > 0) {
    const backupDir = path.join(process.cwd(), "storage", "reconciliation-backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const backupPath = path.join(backupDir, `store-website-reconcile-${Date.now()}.json`);
    fs.writeFileSync(backupPath, JSON.stringify(backupRecords, null, 2), "utf8");
    console.log(`Backup written to: ${backupPath}`);

    for (const report of reports) {
      const company = companies.find((c) => c.id === report.companyId);
      if (!company || !company.website) continue;

      if (report.decision === "SYNC_WEBSITE_TO_COMPANY") {
        const parsed = CompiledWebsiteConfigSchema.parse(company.website.publishedConfig);
        await syncWebsiteConfigToCompany(company.id, parsed, prisma);
        console.log(`  [SYNCED Website -> Company] ${company.slug}`);
      } else if (report.decision === "SYNC_COMPANY_TO_WEBSITE") {
        const syncedPublished = syncCompanyToWebsiteConfig(
          company.website.publishedConfig as any,
          company
        );
        const syncedDraft = company.website.draftConfig
          ? syncCompanyToWebsiteConfig(company.website.draftConfig as any, company)
          : syncedPublished;
        await prisma.website.update({
          where: { id: company.website.id },
          data: {
            draftConfig: syncedDraft as any,
            publishedConfig: syncedPublished as any,
            updatedAt: new Date(),
          },
        });
        console.log(`  [SYNCED Company -> Website] ${company.slug}`);
      }
    }
  }

  const summary = {
    totalStores: reports.length,
    inSync: reports.filter((r) => r.decision === "IN_SYNC").length,
    syncWebsiteToCompany: reports.filter((r) => r.decision === "SYNC_WEBSITE_TO_COMPANY").length,
    syncCompanyToWebsite: reports.filter((r) => r.decision === "SYNC_COMPANY_TO_WEBSITE").length,
    conflictsManualReview: reports.filter((r) => r.decision === "CONFLICT_MANUAL_REVIEW").length,
    skippedNoWebsite: reports.filter((r) => r.decision === "SKIPPED_NO_WEBSITE").length,
  };

  console.log("\nSummary:", JSON.stringify(summary, null, 2));
  const flagged = reports.filter((r) => r.decision !== "IN_SYNC" && r.decision !== "SKIPPED_NO_WEBSITE");
  if (flagged.length > 0) {
    console.log("\nDivergent stores:", JSON.stringify(flagged, null, 2));
  }
}

if (require.main === module) {
  run()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Reconciliation error:", err);
      process.exit(1);
    });
}
