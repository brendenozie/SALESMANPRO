/**
 * Marks a restaurant's existing dishes as cooked to order, so they stop selling out.
 *
 * Dishes saved before `trackStock` existed count down a quantity, usually 1, and go off the menu after that many
 * sales. This finds dishes with no stock record of their own: they were never stock-counted on purpose. Dishes with
 * an inventory record, such as bottled drinks, are left alone.
 *
 *   npx ts-node --transpile-only -r ./scripts/register-paths.js --project tsconfig.worker.json scripts/set-dishes-made-to-order.ts            (lists, changes nothing)
 *   ... scripts/set-dishes-made-to-order.ts --apply [--company <id or slug>]
 */
import prisma from "../server/db/prismadb";

const apply = process.argv.includes("--apply");
const only = process.argv.includes("--company") ? process.argv[process.argv.indexOf("--company") + 1] : null;

async function main() {
  const restaurants = await prisma.company.findMany({
    where: {
      OR: [{ category: { contains: "restaurant", mode: "insensitive" } }, { variant: { contains: "restaurant", mode: "insensitive" } }],
      ...(only ? { AND: [/^[0-9a-f]{24}$/i.test(only) ? { id: only } : { slug: only }] } : {}),
    },
    select: { id: true, name: true },
  });
  for (const r of restaurants) {
    const dishes = await prisma.product.findMany({
      where: { companyId: r.id, OR: [{ trackStock: { isSet: false } }, { trackStock: null }], inventoryItems: { none: {} } },
      select: { id: true, name: true, quantity: true, isAvailable: true },
    });
    if (dishes.length === 0) continue;
    console.log(`${r.name} (${r.id}): ${dishes.length} dishes`);
    for (const d of dishes) {
      console.log(`  ${d.name}: quantity ${d.quantity}${d.isAvailable ? "" : ", off the menu"}`);
      if (!apply) continue;
      await prisma.product.update({ where: { id: d.id }, data: { trackStock: false } });
      const listings = await prisma.marketplaceListings.findMany({ where: { productId: d.id, companyId: r.id }, select: { id: true } });
      // Availability is not changed: only the owner knows which dishes are off on purpose.
      for (const l of listings) await prisma.marketplaceListings.update({ where: { id: l.id }, data: { trackStock: false } });
    }
  }
  console.log(apply ? "Done." : "Nothing was changed. Run again with --apply to save.");
}

main().finally(() => prisma.$disconnect());
