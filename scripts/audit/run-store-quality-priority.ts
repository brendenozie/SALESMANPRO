import prisma from "../../server/db/prismadb";
import { runStoreQualityAudit } from "../../lib/store-quality/audit-engine";
import { runAutomatedStoreTests } from "../../lib/store-quality/test-runner";
import { PRIORITY_AUDIT_SLUGS } from "../../lib/store-quality/types";

async function main() {
  const companies = await prisma.company.findMany({
    where: { slug: { in: [...PRIORITY_AUDIT_SLUGS] }, deletedAt: null },
    select: { id: true, slug: true, name: true },
    orderBy: { slug: "asc" },
  });

  console.log(`Found ${companies.length} priority stores to audit.\n`);
  for (const c of companies) {
    const res = await runStoreQualityAudit(c.id, {
      auditedByName: "Initial Certification Audit",
      scope: "FULL",
      persist: true,
    });
    const testRun = await runAutomatedStoreTests({
      companyId: c.id,
      scope: "FULL",
    });
    console.log(
      `${c.slug.padEnd(32)} | ${res.verticalKey.padEnd(28)} | Score: ${String(res.overallScore).padStart(5)} (${res.scoreBand.padEnd(17)}) | Comp: ${String(res.functionalCompletion).padStart(5)}% | Tests: ${testRun.passedTests}/${testRun.totalTests} | Crit: ${res.criticalCount} High: ${res.highCount}`
    );
  }
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
