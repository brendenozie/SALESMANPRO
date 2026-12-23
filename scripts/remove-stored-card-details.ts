/**
 * Removes card numbers, expiry dates and security codes that older checkouts saved inside orders
 * (CustomerOrder.channelMetadata). New orders no longer store them. Prints counts only, never values.
 *
 *   npx ts-node --transpile-only -r ./scripts/register-paths.js --project tsconfig.worker.json scripts/remove-stored-card-details.ts            (counts, changes nothing)
 *   ... scripts/remove-stored-card-details.ts --apply                                                                                          (removes them; cannot be undone)
 *
 * Backups and SyncChangeLog payloads made before this runs can hold copies too.
 */
import prisma from "../server/db/prismadb";
import { runWithoutSyncHook } from "../lib/sync/prismaSyncMiddleware";
import { withoutCardDetails } from "../lib/orders/centralizedCreateOrder";

const apply = process.argv.includes("--apply");

async function main() {
  let cursor: string | undefined;
  let scanned = 0;
  let found = 0;
  for (;;) {
    const rows = await prisma.customerOrder.findMany({
      select: { id: true, channelMetadata: true },
      orderBy: { id: "asc" },
      take: 500,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (rows.length === 0) break;
    cursor = rows[rows.length - 1].id;
    scanned += rows.length;
    for (const row of rows) {
      const clean = withoutCardDetails(row.channelMetadata);
      if (JSON.stringify(clean) === JSON.stringify(row.channelMetadata)) continue;
      found++;
      if (apply) await runWithoutSyncHook(() => prisma.customerOrder.update({ where: { id: row.id }, data: { channelMetadata: clean as any } }));
    }
  }
  console.log(`${scanned} orders checked. ${found} held card fields${apply ? " and were cleaned" : ". Nothing was changed; run again with --apply to remove them"}.`);
}

main().finally(() => prisma.$disconnect());
