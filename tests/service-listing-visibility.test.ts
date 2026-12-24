/**
 * tests/service-listing-visibility.test.ts
 *
 * A store's services must all show on its website. Stock levels and old records without newer fields
 * must never make one disappear. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/visibility_test?replicaSet=rs0" npm run test:service-listings
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import prisma from "../server/db/prismadb";
import { findCompanyCached } from "../lib/company-fetcher";
import { getTenantProductDetail } from "../lib/tenant-product-service";
import { syncMarketplaceListingsTx } from "../lib/inventory/inventory-service";
import ServicesPage from "../app/site/[slug]/service-provider/products/page";
import * as quoteApi from "../app/api/services/quote/route";
import * as listingApi from "../app/api/admin/post-market-list/route";
import * as limits from "../lib/subscriptions/enforce-limits";
(limits as any).enforceMarketplaceAccess = async () => ({ allowed: true });
(limits as any).enforceMarketplaceItemLimit = async () => ({ allowed: true });

const id = () => randomBytes(12).toString("hex");
const SHOWN = ["No availability", "No fields", "No status", "Normal", "Zero stock"];

async function main() {
  const [store, owner, cat, stock] = [id(), id(), id(), id()];
  const slug = `shop-${store}`;
  const oid = ($oid: string) => ({ $oid });
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: oid(owner), email: `${owner}@example.com`, role: "ADMIN", companyId: oid(store) }] } as any);
  await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: oid(store), name: "Shop", slug, ownerId: oid(owner), categoryType: "Service Provider", contactEmail: "shop@example.com", contactPhone: "0700000000", description: "x" }] } as any);
  await prisma.$runCommandRaw({ insert: "ProductCategory", documents: [{ _id: oid(cat), name: "Cleaning", slug: cat, status: "ACTIVE" }] } as any);
  await prisma.$runCommandRaw({ insert: "Product", documents: [{ _id: oid(stock), companyId: oid(store), name: "Linked", quantity: 0, isAvailable: false, status: "ACTIVE" }] } as any);
  const ids: Record<string, string> = {};
  const row = (name: string, more: any) => ({ _id: oid((ids[name] = id())), companyId: oid(store), name, sellingPrice: 500, finalPrice: 500, subCategory: {}, ...more });
  await prisma.$runCommandRaw({
    insert: "marketplaceListings",
    documents: [
      // Hidden ones first, and many, so they cannot use up the landing page's places.
      ...Array.from({ length: 14 }, (_, i) => row(`Draft ${i}`, { status: "DRAFT", isAvailable: true })),
      row("Normal", { status: "ACTIVE", isAvailable: true }),
      row("Zero stock", { status: "ACTIVE", isAvailable: false, quantity: 0 }),
      row("No status", { isAvailable: true }),
      row("No availability", { status: "ACTIVE" }),
      row("No fields", {}),
    ],
  } as any);

  let failed = 0;
  const check = async (name: string, run: () => Promise<void>) => {
    try { await run(); console.log(`PASS ${name}`); } catch (e: any) { failed++; console.log(`FAIL ${name}\n  ${e.message}`); }
  };
  const list = async (query: any = {}) =>
    ((await ServicesPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(query) })) as any).props;
  const names = (rows: any[]) => rows.map((r) => r.name).sort();

  await check("the landing page gets every service, and no draft", async () => {
    const company: any = await findCompanyCached(slug, "page");
    assert.deepEqual(names(company.marketplaceListings), SHOWN);
  });
  await check("the service list shows every service, and no draft", async () => {
    const all = await list();
    assert.deepEqual([names(all.services), all.total], [SHOWN, SHOWN.length]);
    assert.deepEqual(names((await list({ search: "zero" })).services), ["Zero stock"]);
    assert.deepEqual(names((await list({ ids: `${ids["Zero stock"]},${ids["Draft 0"]}` })).services), ["Zero stock"], "a direct link does not reveal a draft");
  });
  await check("a service page and its price open, but not for a draft", async () => {
    const quote = async (name: string) =>
      (await (quoteApi.GET as any)(new NextRequest(`http://shop.test/api/services/quote?companyId=${store}&serviceId=${ids[name]}`), { params: Promise.resolve({}) })).status;
    assert.deepEqual([await quote("No fields"), await quote("Draft 0")], [200, 404]);
    assert.ok(await getTenantProductDetail(slug, ids["No fields"]));
    assert.equal(await getTenantProductDetail(slug, ids["Draft 0"]), null);
  });
  await check("saving a service linked to an item with no stock keeps it open, and the owner can switch it off", async () => {
    const token = await encode({ secret: process.env.NEXTAUTH_SECRET!, token: { sub: owner, id: owner, role: "ADMIN", companyId: store, emailVerified: true, isActive: true } as any });
    const save = async (method: "POST" | "PUT", extra: any) => {
      const body = { companyId: store, name: "Linked Wash", productId: stock, productCategoryId: cat, sellingPrice: 900, quantity: 0, isAvailable: true, itemType: "SERVICE", showOnGhuba: false, listingTransactionType: "SALE", duration: "45 mins", subCategory: {}, status: "ACTIVE", ...extra };
      const res = await (listingApi as any)[method](new NextRequest("http://shop.test/api/admin/post-market-list", { method, headers: { cookie: `next-auth.session-token=${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({}) });
      const json = await res.json();
      assert.ok(res.status < 300, JSON.stringify(json));
      return json.data?.id;
    };
    const service = await save("POST", {});
    const open = async () => (await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: service } })).isAvailable;
    assert.equal(await open(), true, "saved");
    await syncMarketplaceListingsTx(prisma, stock, 0);
    assert.equal(await open(), true, "after a stock change");
    await save("PUT", { id: service, isAvailable: false });
    assert.equal(await open(), false, "switched off by the owner");
  });

  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
