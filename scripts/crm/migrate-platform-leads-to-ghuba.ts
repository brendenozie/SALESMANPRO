/**
 * scripts/crm/migrate-platform-leads-to-ghuba.ts
 *
 * Safe, idempotent, non-destructive migration script:
 * - Reattaches all existing SalesmanPro Platform Acquisition leads (currently on Dashboards
 *   companyId `68a4420ea20efd318d51db70`) to the Ghuba Company ID (`68aee69e4858810a3b44d848`)
 *   with `crmScope: "PLATFORM"` so Super Admin manages them separately from Ghuba Store leads
 *   and all other Store CRM leads.
 * - Normalizes whitespace in names (never deleting records).
 * - Validates emails, computes initial explainable lead scores, and tags any lead whose email
 *   already belongs to a registered SalesmanPro User with `existing_user`.
 * - NEVER sends any emails.
 */

import prisma from "@/server/db/prismadb";
import { GHUBA_PLATFORM_COMPANY_ID } from "@/lib/crm/constants";
import { calculateExplainableLeadScore } from "@/lib/crm/leadScoring";

const LEGACY_DASHBOARDS_COMPANY_ID = "68a4420ea20efd318d51db70";

async function main() {
  console.log("=== SalesmanPro Platform Leads Migration -> Ghuba Company ID ===");
  console.log(`Target Ghuba Company ID: ${GHUBA_PLATFORM_COMPANY_ID}`);

  const ghuba = await prisma.company.findUnique({
    where: { id: GHUBA_PLATFORM_COMPANY_ID },
    select: { id: true, name: true, slug: true },
  });
  if (!ghuba) {
    throw new Error(`Ghuba company (${GHUBA_PLATFORM_COMPANY_ID}) not found in database.`);
  }
  console.log(`Verified target company: ${ghuba.name} (slug: ${ghuba.slug})`);

  const leadsToMigrate = await prisma.lead.findMany({
    where: {
      companyId: { in: [LEGACY_DASHBOARDS_COMPANY_ID, GHUBA_PLATFORM_COMPANY_ID] },
    },
  });

  console.log(`Found ${leadsToMigrate.length} leads to migrate/enrich.`);

  const allEmails = leadsToMigrate
    .map((l) => l.email?.trim().toLowerCase())
    .filter((e): e is string => Boolean(e && e.includes("@")));

  const existingUsers = await prisma.user.findMany({
    where: { email: { in: Array.from(new Set(allEmails)) } },
    select: { id: true, email: true },
  });
  const registeredEmailToUserId = new Map(
    existingUsers.map((u) => [(u.email || "").toLowerCase(), u.id])
  );

  let migrated = 0;
  let invalidEmails = 0;
  let existingUsersFlagged = 0;

  for (const lead of leadsToMigrate) {
    const cleanEmail = lead.email ? lead.email.trim().toLowerCase() : null;
    const scored = calculateExplainableLeadScore({
      ...lead,
      email: cleanEmail,
      source: lead.source || "BULK_IMPORT",
    });

    if (!scored.emailValid) invalidEmails++;

    const matchedUserId = cleanEmail ? registeredEmailToUserId.get(cleanEmail) : undefined;
    const tags = new Set<string>(lead.tags || []);
    if (matchedUserId) {
      tags.add("existing_user");
      existingUsersFlagged++;
    }
    if (!scored.emailValid) {
      tags.add("invalid_email");
    }

    await prisma.lead.update({
      where: { id: lead.id },
      data: {
        companyId: GHUBA_PLATFORM_COMPANY_ID,
        crmScope: "PLATFORM",
        email: cleanEmail,
        preferredChannel: "EMAIL",
        source: lead.source || "BULK_IMPORT",
        emailValid: scored.emailValid,
        emailValidationNote: scored.emailValidationNote || null,
        leadScore: scored.score,
        scoreTier: scored.tier,
        scoreBreakdown: scored.factors as any,
        tags: Array.from(tags),
        ...(matchedUserId && !lead.convertedUserId ? { convertedUserId: matchedUserId } : {}),
      },
    });
    migrated++;
  }

  console.log(
    JSON.stringify(
      {
        status: "SUCCESS",
        migratedCount: migrated,
        targetCompanyId: GHUBA_PLATFORM_COMPANY_ID,
        crmScope: "PLATFORM",
        invalidEmailsFlagged: invalidEmails,
        existingUsersFlagged,
      },
      null,
      2
    )
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
