/**
 * tests/theme-ecosystem-integrity-audit.test.ts
 *
 * Automated Theme Ecosystem Integrity & Regression Gate for SalesmanPro (57 Canonical Templates).
 * Covers:
 *   Layer A: Theme registration, layout directory existence, and alias/legacy template resolution
 *   Layer B: Data preservation, hero fallback safety, and cross-tenant detail page isolation
 *   Layer C: Tenant-aware product card navigation, tokenized ID round-tripping, and Hero CTA routes
 *   Layer D: Runtime crash guards (setScrolled / Part typo) and vertical admin/staff routing
 */

import assert from "assert";
import fs from "fs";
import path from "path";
import { TEMPLATE_REGISTRY, resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { applyWebsiteConfigToStoreData } from "@/lib/website-builder/applyWebsiteConfigToStoreData";
import { getTenantProductPublicUrl, extractListingId } from "@/lib/ghuba-slug";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import { resolveDestinationFromToken } from "@/lib/auth/destinationResolver";

const ROOT = process.cwd();
const LAYOUTS_DIR = path.join(ROOT, "components", "site", "layouts");
const APP_SITE_DIR = path.join(ROOT, "app", "site", "[slug]");

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err?.message || err}`);
  }
}

function walkTsx(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkTsx(full, acc);
    else if (/\.tsx$/.test(e.name)) acc.push(full);
  }
  return acc;
}

console.log("\n=== SalesmanPro 57-Theme Integrity & Regression Suite ===\n");

// --- LAYER A: THEME REGISTRATION ---
test("A1: Registry contains >= 54 canonical templates (57 registered)", () => {
  const templates = Object.values(TEMPLATE_REGISTRY);
  assert.ok(templates.length >= 54, `Expected >= 54 templates, got ${templates.length}`);
});

test("A2: Every registered template has an existing shellLayout directory on disk", () => {
  const missing: string[] = [];
  for (const t of Object.values(TEMPLATE_REGISTRY)) {
    const dir = path.join(LAYOUTS_DIR, t.shellLayout);
    if (!fs.existsSync(dir)) missing.push(`${t.id} -> ${t.shellLayout}`);
  }
  assert.deepStrictEqual(missing, [], `Missing layout directories: ${missing.join(", ")}`);
});

test("A3: Legacy publishedConfig templateKey ('Modern Shop (v1)') normalizes to canonical 'ecommerce-default@v1'", () => {
  const resolved = resolveCanonicalTemplate(undefined, undefined, "Modern Shop (v1)");
  assert.strictEqual(resolved.id, "ecommerce-default@v1");
});

test("A4: Distinct similarly-named themes remain independent (automotive vs automotive-2 vs automotive-store, courses 1/2/3, security 1/2)", () => {
  assert.strictEqual(resolveCanonicalTemplate("automotive", "car dealership").id, "automotive@v1");
  assert.strictEqual(resolveCanonicalTemplate("automotive", "car dealership 2").id, "automotive-2@v1");
  assert.strictEqual(resolveCanonicalTemplate("e-commerce", "automotive store").id, "ecommerce-accessories@v1");
  assert.strictEqual(resolveCanonicalTemplate("educational & online courses", "online learning").id, "courses@v1");
  assert.strictEqual(resolveCanonicalTemplate("educational & online courses", "courses layout 2").id, "courses-2@v1");
  assert.strictEqual(resolveCanonicalTemplate("educational & online courses", "courses layout 3").id, "courses-3@v1");
  assert.strictEqual(resolveCanonicalTemplate("security", "security services").id, "security@v1");
  assert.strictEqual(resolveCanonicalTemplate("security", "security consulting").id, "security-2@v1");
});

// --- LAYER B: DATA INTEGRITY & CROSS-TENANT ISOLATION ---
test("B1: applyWebsiteConfigToStoreData does NOT inject hardcoded cocktail image when bannerUrl & heroSlides are empty", () => {
  const base: any = {
    id: "507f1f77bcf86cd799439011",
    name: "Baby Duka",
    slug: "baby-duka",
    bannerUrl: "",
    heroSlides: [],
  };
  const result = applyWebsiteConfigToStoreData(base, { pages: [], componentOverrides: {} }, "home");
  const img = result.heroSlides?.[0]?.imageUrl || "";
  assert.ok(!img.includes("1514362545857-3bc16c4c7d1b"), `Unexpected hardcoded cocktail fallback image: ${img}`);
});

test("B2: applyWebsiteConfigToStoreData preserves saved DB heroSlides when website config has no overrides", () => {
  const base: any = {
    id: "507f1f77bcf86cd799439011",
    name: "Baby Duka",
    slug: "baby-duka",
    heroSlides: [
      { id: "s1", headline: "Sweet Dreams for Little Ones", imageUrl: "https://cdn.example.com/baby.png", ctaLink: "/babyecommerce/products" },
    ],
  };
  const result = applyWebsiteConfigToStoreData(base, { pages: [], componentOverrides: {} }, "home");
  assert.strictEqual(result.heroSlides[0].headline, "Sweet Dreams for Little Ones");
  assert.strictEqual(result.heroSlides[0].imageUrl, "https://cdn.example.com/baby.png");
});

test("B3: Tenant detail pages enforce companyId isolation and strip buyingPrice", () => {
  const guardedPages = [
    "realestate/listings/[id]/page.tsx",
    "automotive/listings/[id]/page.tsx",
    "propertymanagement/listings/[id]/page.tsx",
    "fitness/listings/[id]/page.tsx",
    "fitness/products/[id]/page.tsx",
  ];
  for (const rel of guardedPages) {
    const content = fs.readFileSync(path.join(APP_SITE_DIR, rel), "utf8");
    assert.ok(content.includes("companyId: company.id"), `${rel} missing companyId: company.id tenant guard`);
    assert.ok(!content.includes("Number(listing.buyingPrice"), `${rel} leaks listing.buyingPrice to client`);
  }
});

// --- LAYER C: NAVIGATION & HERO INTEGRITY ---
test("C1: getTenantProductPublicUrl generates tenant-prefixed /site/{slug} URLs on localhost/hub and round-trips listing ID", () => {
  const fakeId = "664a38f123456789abcdef01";
  const url = getTenantProductPublicUrl("/babyecommerce/products", { id: fakeId, name: "Organic Cotton Onesie" }, "baby-duka");
  assert.ok(url.startsWith("/site/baby-duka/babyecommerce/products/organic-cotton-onesie--"), `Unexpected URL: ${url}`);
  const lastSeg = url.split("/").pop() || "";
  assert.strictEqual(extractListingId(lastSeg), fakeId);
});

test("C2: Zero undefined setScrolled() or stray Part} runtime crash patterns across all 56 layouts", () => {
  const files = walkTsx(LAYOUTS_DIR);
  const badScrolled: string[] = [];
  const badPart: string[] = [];
  for (const f of files) {
    const c = fs.readFileSync(f, "utf8");
    if (/\bsetScrolled\(/.test(c) && !/\bsetScrolled\b\s*\]/.test(c)) {
      badScrolled.push(path.relative(LAYOUTS_DIR, f));
    }
    if (/^\s*Part\}/m.test(c)) {
      badPart.push(path.relative(LAYOUTS_DIR, f));
    }
  }
  assert.deepStrictEqual(badScrolled, [], `Undefined setScrolled() found in: ${badScrolled.join(", ")}`);
  assert.deepStrictEqual(badPart, [], `Stray Part} typo found in: ${badPart.join(", ")}`);
});

test("C3: Reported Duka HeroSlider components use valid theme-specific CTA links (no dead /shop or wrong-theme links)", () => {
  const checks: Array<{ file: string; forbidden: string[]; required: string }> = [
    { file: "EcommerceBabyLayout/body/components/HeroSlider/index.tsx", forbidden: ["/babyecommerce/toys"], required: "/babyecommerce/products" },
    { file: "EcommerceCakeLayout/body/components/HeroSlider/index.tsx", forbidden: ["/ecommerce/products"], required: "/cakeecommerce/products" },
    { file: "EcommerceWatchLayout/body/components/HeroSlider/index.tsx", forbidden: ["'/shop'"], required: "/watchecommerce/products" },
    { file: "EcommerceGlassesLayout/body/components/HeroSlider/index.tsx", forbidden: ['href="/shop"'], required: "/glassesecommerce/products" },
    { file: "EcommerceFlowersLayout/body/components/HeroSlider/index.tsx", forbidden: ["'/shop'", "'/collection'"], required: "/flowersecommerce/products" },
  ];
  for (const chk of checks) {
    const content = fs.readFileSync(path.join(LAYOUTS_DIR, chk.file), "utf8");
    for (const bad of chk.forbidden) {
      assert.ok(!content.includes(bad), `${chk.file} still contains dead/wrong CTA link ${bad}`);
    }
    assert.ok(content.includes(chk.required), `${chk.file} missing expected CTA route ${chk.required}`);
  }
});

test("C4: EcommerceEarphonesLayout ProductCard uses tokenized getTenantProductPublicUrl", () => {
  const content = fs.readFileSync(
    path.join(LAYOUTS_DIR, "EcommerceEarphonesLayout/body/components/ProductCard/index.tsx"),
    "utf8"
  );
  assert.ok(content.includes("getTenantProductPublicUrl('/earphonesecommerce/products'"), "Earphones ProductCard should use getTenantProductPublicUrl");
  assert.ok(!content.includes("href={`/products/${product.id}`}"), "Earphones ProductCard still has raw /products/${product.id} link");
});

// --- LAYER D: ADMIN & STAFF ROUTING ---
test("D1: Vertical taxonomy resolver maps distinct business types to distinct admin dashboards", () => {
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Restaurant & Food Delivery", slug: "restaurant-food-delivery" }).verticalKey, "restaurant-food-delivery");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Barbershop", slug: "barbershop" }).verticalKey, "barbershop");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Drycleaning", slug: "drycleaning" }).verticalKey, "drycleaning");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Real Estate", slug: "real-estate" }).verticalKey, "real-estate");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Property Management", slug: "property-management" }).verticalKey, "property-management");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Healthcare & Clinics", slug: "healthcare-clinics" }).verticalKey, "healthcare-clinics");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Logistics", slug: "logistics" }).verticalKey, "logistics");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Security", variant: "Security Services", slug: "security-services" }).verticalKey, "security-services");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "Automotive", variant: "Car Dealership 2", slug: "automotive-2" }).verticalKey, "automotive-2");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "E-commerce", variant: "Automotive Store", slug: "automotive-store" }).verticalKey, "automotive-store");
});

test("D2: Staff & role destination routing isolates roles to their store-specific paths", () => {
  assert.strictEqual(resolveDestinationFromToken({ role: "ADMIN", companySlug: "baby-duka" }), "/admin/baby-duka");
  assert.strictEqual(resolveDestinationFromToken({ role: "STAFF", companySlug: "baby-duka" }), "/admin/baby-duka");
  assert.strictEqual(resolveDestinationFromToken({ role: "CASHIER", companySlug: "baby-duka" }, { platform: "WPF" }), "/admin/baby-duka/storepos");
  assert.strictEqual(resolveDestinationFromToken({ role: "DRIVER", companySlug: "logistics" }), "/admin/logistics/store-transport-routes");
  assert.strictEqual(resolveDestinationFromToken({ role: "RIDER" }), "/ghuba/rider/dashboard");
  assert.strictEqual(resolveDestinationFromToken({ role: "DOCTOR" }), "/doctor");
  assert.strictEqual(resolveDestinationFromToken({ role: "CLIENT" }), "/clients");
  assert.strictEqual(resolveDestinationFromToken({ role: "SUPER_ADMIN" }), "/dashboards");
  assert.strictEqual(resolveDestinationFromToken({ role: "STAFF", isActive: false }), "/unauthorized?reason=inactive");
});

console.log(`\n=== Results: ${passed} PASSED, ${failed} FAILED ===\n`);
if (failed > 0) process.exit(1);
