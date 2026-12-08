/**
 * tests/hero-promo-clickthrough.e2e.test.ts
 *
 * Playwright E2E click-through verification for Hero & Promo Section destinations.
 * Usage:
 *   BASE_URL=http://localhost:3000 STORE_SLUG=my-store npx ts-node --transpile-only -r ./scripts/register-paths.js --project tsconfig.worker.json tests/hero-promo-clickthrough.e2e.test.ts
 */

import assert from "assert";

async function runE2E() {
  const baseUrl = process.env.BASE_URL || "http://localhost:3000";
  const slug = process.env.STORE_SLUG;

  if (!slug) {
    console.log("SKIP: Set STORE_SLUG=<tenant-slug> against a running server to run live Playwright click-through E2E.");
    return;
  }

  let playwright: any;
  try {
    playwright = require("playwright");
  } catch {
    console.log("SKIP: playwright package not installed in this environment.");
    return;
  }

  const browser = await playwright.chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const storefrontUrl = `${baseUrl}/site/${slug}`;
    await page.goto(storefrontUrl, { waitUntil: "networkidle", timeout: 30000 });

    // Find Hero or Promo CTA link pointing to a product/listing detail page
    const links = await page.$$eval("a[href]", (els: HTMLAnchorElement[]) =>
      els
        .map((a) => a.getAttribute("href") || "")
        .filter((h) => h.includes(`/site/${slug}/`) && (h.includes("/products/") || h.includes("/listings/") || h.includes("/services/")))
    );

    assert.ok(links.length > 0, `Expected at least 1 tenant-scoped hero/promo/product link on ${storefrontUrl}`);
    const targetHref = links[0];

    await page.click(`a[href="${targetHref}"]`);
    await page.waitForLoadState("networkidle", { timeout: 15000 });

    const currentUrl = page.url();
    assert.ok(currentUrl.includes(targetHref), `Expected navigation to ${targetHref}, got ${currentUrl}`);
    const statusText = await page.textContent("body");
    assert.ok(statusText && !statusText.includes("404"), "Detail page should render without 404");

    console.log(`PASS: Clicked ${targetHref} -> rendered ${currentUrl}`);
  } finally {
    await browser.close();
  }
}

runE2E().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
