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
import { computeDigitalAwareShipping, isDigitalCartItem } from "@/lib/shop/digital-checkout";
import {
  issueDownloadEntitlementsForPaidOrder,
  authorizeAndGenerateSignedDownloadUrl,
} from "@/lib/digital-products/entitlement-service";
import { transformCompanyToStoreForm } from "@/utils/transformPrismaToStoreForm";
import { buildPageTitle } from "@/lib/seo/title-builder";
import { buildPageDescription } from "@/lib/seo/description-builder";
import { cleanHost, buildCanonicalUrl } from "@/lib/seo/canonical-builder";

const ROOT = process.cwd();
const LAYOUTS_DIR = path.join(ROOT, "components", "site", "layouts");
const APP_SITE_DIR = path.join(ROOT, "app", "site", "[slug]");

let passed = 0;
let failed = 0;
const queue: Array<{ name: string; fn: () => void | Promise<void> }> = [];

function test(name: string, fn: () => void | Promise<void>) {
  queue.push({ name, fn });
}

async function runAllTests() {
  for (const t of queue) {
    try {
      await t.fn();
      passed++;
      console.log(`  PASS  ${t.name}`);
    } catch (err: any) {
      failed++;
      console.error(`  FAIL  ${t.name}`);
      console.error(`        ${err?.message || err}`);
    }
  }
  console.log(`\n=== Results: ${passed} PASSED, ${failed} FAILED ===\n`);
  if (failed > 0) process.exit(1);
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
    "fitness/listings/[id]/page.tsx",
    "fitness/products/[id]/page.tsx",
  ];
  for (const rel of guardedPages) {
    const content = fs.readFileSync(path.join(APP_SITE_DIR, rel), "utf8");
    assert.ok(content.includes("companyId: company.id"), `${rel} missing companyId: company.id tenant guard`);
    assert.ok(!content.includes("Number(listing.buyingPrice"), `${rel} leaks listing.buyingPrice to client`);
  }
  // Real Estate and Property Management read through one guarded function.
  for (const theme of ["realestate", "propertymanagement"]) {
    const page = fs.readFileSync(path.join(APP_SITE_DIR, `${theme}/listings/[id]/page.tsx`), "utf8");
    assert.ok(page.includes("findPublicProperty(company.id,") && !page.includes("prisma"), `${theme} detail page must read through findPublicProperty`);
  }
  const search = fs.readFileSync(path.join(process.cwd(), "lib/properties/publicSearch.ts"), "utf8");
  assert.ok(/findFirst\(\{ where: \{ id, companyId \}, select: PUBLIC_PROPERTY_SELECT/.test(search), "findPublicProperty must match companyId and select public columns");
  assert.ok(!/buyingPrice|costPrice|profitMargin/.test(search.split("PUBLIC_PROPERTY_SELECT = {")[1].split("}")[0]), "public columns must not include costs");
  // So do car dealerships.
  const vehiclePage = fs.readFileSync(path.join(APP_SITE_DIR, "automotive/listings/[id]/page.tsx"), "utf8");
  assert.ok(vehiclePage.includes("findPublicVehicle(company.id,") && !vehiclePage.includes("prisma"), "vehicle page must read through findPublicVehicle");
  const vehicles = fs.readFileSync(path.join(process.cwd(), "lib/automotive/publicVehicles.ts"), "utf8");
  assert.ok(vehicles.includes("where: { companyId, id: { in: wanted } }, select: PUBLIC_VEHICLE_SELECT"), "loadVehicles must match companyId and select public columns");
  assert.ok(!/buyingPrice|reconCost|profitMargin|inspectionSummary|\bvin\b/.test(vehicles.split("PUBLIC_VEHICLE_SELECT = {")[1].split("}")[0]), "public vehicle columns must not include costs, notes or the VIN");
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

test("C5: All 8 non-Duka Hero components wrap CTAs with buildUrl() and valid theme-specific routes", () => {
  const heroChecks = [
    { file: "EcommerceBikeLayout/body/components/HeroSlider/index.tsx", required: "/bikeecommerce/products" },
    { file: "FashionLayout/body/components/HeroSlider/index.tsx", required: "/fashionecommerce/products" },
    { file: "FurnitureLayout/body/components/HeroSlider/index.tsx", required: "/furnitureecommerce/products" },
    { file: "HealthcareLayout/body/components/HeroSection/index.tsx", required: "/healthcare/booking" },
    { file: "MarketplaceLayout/body/components/HeroSection/index.tsx", required: "/marketplace/products" },
    { file: "NonprofitLayout/body/components/HeroSection/index.tsx", required: "/nonprofit/impact" },
    { file: "SecurityLayout/body/components/HeroSection/index.tsx", required: "/security/contact" },
    { file: "Security2Layout/body/components/HeroSection/index.tsx", required: "/security2/contact" },
  ];
  for (const chk of heroChecks) {
    const c = fs.readFileSync(path.join(LAYOUTS_DIR, chk.file), "utf8");
    assert.ok(c.includes("buildUrl("), `${chk.file} missing buildUrl() call`);
    assert.ok(c.includes(chk.required), `${chk.file} missing route ${chk.required}`);
  }
});

// --- LAYER E: PHASE 6 DIGITAL PRODUCTS & ENTITLEMENT ENGINE ---
test("E1: Digital-only cart bypasses shipping charges and address requirement", () => {
  const digitalCart = [
    { id: "1", name: "Mastering Next.js E-Book", ebooks: [{ url: "private/book.pdf" }] },
    { id: "2", name: "SaaS Pitch Deck Template", isDigital: true },
  ];
  const res = computeDigitalAwareShipping(digitalCart, 500);
  assert.strictEqual(res.isDigitalOnly, true);
  assert.strictEqual(res.requiresShipping, false);
  assert.strictEqual(res.effectiveShippingCost, 0);
  assert.strictEqual(isDigitalCartItem({ category: "E-books" }), true);
});

test("E2: Mixed digital + physical cart retains physical shipping requirement", () => {
  const mixedCart = [
    { id: "1", name: "PDF Study Guide", productType: "DIGITAL" },
    { id: "2", name: "Hardcover Textbook", category: "Books" },
  ];
  const res = computeDigitalAwareShipping(mixedCart, 350);
  assert.strictEqual(res.isDigitalOnly, false);
  assert.strictEqual(res.hasDigitalItems, true);
  assert.strictEqual(res.requiresShipping, true);
  assert.strictEqual(res.effectiveShippingCost, 350);
});

test("E3: Digital entitlement service blocks issuance when paymentVerified=false and blocks unauthenticated downloads", async () => {
  let threw = false;
  try {
    await issueDownloadEntitlementsForPaidOrder({
      companyId: "507f1f77bcf86cd799439011",
      orderId: "ord-123",
      customerEmail: "buyer@example.com",
      listingIds: ["507f1f77bcf86cd799439012"],
      paymentVerified: false,
    });
  } catch (e: any) {
    threw = String(e?.message || "").includes("PAYMENT_NOT_VERIFIED");
  }
  assert.strictEqual(threw, true, "Must reject entitlement issuance when paymentVerified is false");

  const unauth = await authorizeAndGenerateSignedDownloadUrl({
    companyId: "507f1f77bcf86cd799439011",
    entitlementId: "507f1f77bcf86cd799439012",
  });
  assert.strictEqual(unauth.ok, false);
  assert.strictEqual((unauth as any).status, 401);
});

test("E4: All storefront theme /profile pages wire CustomerDownloadsPanel and admin upload API enforces private S3 + RBAC", () => {
  const dirs = fs.readdirSync(APP_SITE_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  const missingDownloads: string[] = [];
  let profileCount = 0;
  for (const d of dirs) {
    const p = path.join(APP_SITE_DIR, d, "profile", "page.tsx");
    if (!fs.existsSync(p)) continue;
    profileCount++;
    let c = fs.readFileSync(p, "utf8");
    // The media profile sends people to their library page, which holds the downloads.
    if (c.includes(`redirect(buildTenantUrl({ slug, path: "/${d}/dashboard"`)) {
      c = fs.readFileSync(path.join(APP_SITE_DIR, d, "dashboard", "page.tsx"), "utf8");
    }
    // The dealership account page is one shared component.
    if (c.includes("<MyDealership />")) c = fs.readFileSync(path.join(ROOT, "components/site/automotive/MyDealership.tsx"), "utf8");
    // Booking websites share the Services theme's account page.
    if (c.includes("from '../../service-provider/profile/page'")) c = fs.readFileSync(path.join(APP_SITE_DIR, "service-provider", "profile", "page.tsx"), "utf8");
    if (!c.includes("CustomerDownloadsPanel")) missingDownloads.push(d);
  }
  assert.ok(profileCount >= 50, `Expected >= 50 theme profile pages, found ${profileCount}`);
  assert.deepStrictEqual(missingDownloads, [], `Profile pages missing CustomerDownloadsPanel: ${missingDownloads.join(", ")}`);

  const adminApi = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "digital-assets", "route.ts"), "utf8");
  assert.ok(adminApi.includes("canAccessCompanyAdmin"), "Admin digital-assets API must enforce canAccessCompanyAdmin");
  assert.ok(adminApi.includes("private/digital-assets/"), "Admin digital-assets API must store files under private/digital-assets/");
});

test("E5: All 3 product/marketplace creation modals wire 1-step private S3 digital asset uploads", () => {
  const modals = [
    "components/AddToProductMarketModal.tsx",
    "components/AddProductModal.tsx",
    "components/ghuba/seller/GhubaQuickListingModal.tsx",
  ];
  for (const rel of modals) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(
      content.includes('from "@/lib/digital-products/client-upload"') ||
      content.includes("from '@/lib/digital-products/client-upload'"),
      `${rel} missing uploadPrivateDigitalAssets import`
    );
    assert.ok(content.includes("uploadPrivateDigitalAssets("), `${rel} missing uploadPrivateDigitalAssets() invocation`);
  }
  const helper = fs.readFileSync(path.join(ROOT, "lib", "digital-products", "client-upload.ts"), "utf8");
  assert.ok(helper.includes("/api/admin/digital-assets"), "client-upload helper must target /api/admin/digital-assets");
  const adminApi = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "digital-assets", "route.ts"), "utf8");
  assert.ok(adminApi.includes("prisma.marketplaceListings") && adminApi.includes("prisma.product"), "Admin digital-assets API must support both marketplaceListings and product ownership");
});

test("E6: LMS enroll fixes undeclared auth.user bug and syncPayment wires unified Course + Fitness + Digital fulfillment", () => {
  const lmsEnroll = fs.readFileSync(path.join(ROOT, "app", "api", "lms", "enroll", "route.ts"), "utf8");
  assert.ok(!lmsEnroll.includes("auth.user"), "app/api/lms/enroll/route.ts must not reference undeclared auth.user");
  assert.ok(
    lmsEnroll.includes("validateAndPricePromoCode") || lmsEnroll.includes("evaluateCheckoutBenefits"),
    "LMS enroll must support 100%-off promo codes / benefits"
  );

  const syncPayment = fs.readFileSync(path.join(ROOT, "lib", "payments", "syncPayment.ts"), "utf8");
  assert.ok(syncPayment.includes("fulfillOrderAccessEntitlements"), "syncPayment must call fulfillOrderAccessEntitlements on COMPLETED");
  assert.ok(syncPayment.includes("revokeOrderAccessEntitlements"), "syncPayment must call revokeOrderAccessEntitlements on REFUNDED");
});

test("E7: Offers engine enforces percentage, fixed, 100%-off free order, expiry, global cap, per-user cap & tenant isolation", () => {
  const { evaluatePromoDiscount } = require("../lib/digital-products/offers-service");
  const now = new Date("2026-11-24T12:00:00Z");
  const basePromo = {
    id: "promo1",
    companyId: "compA",
    name: "Launch Offer",
    code: "LAUNCH100",
    discountType: "PERCENTAGE",
    discountValue: 100,
    startDate: "2026-11-01T00:00:00Z",
    endDate: "2026-12-01T00:00:00Z",
    status: "ACTIVE",
    maxRedemptions: 10,
    redemptionCount: 2,
    perUserLimit: 1,
    applicableTargetType: "COURSE",
    applicableTargetIds: [],
    redemptions: [{ email: "used@example.com", userId: "u_used" }],
  };

  // 100% off free order
  const free = evaluatePromoDiscount({
    promo: basePromo,
    companyId: "compA",
    subtotal: 4500,
    customerEmail: "new@example.com",
    targetType: "COURSE",
    now,
  });
  assert.strictEqual(free.valid, true);
  assert.strictEqual(free.finalAmount, 0);
  assert.strictEqual(free.isFreeOrder, true);

  // Per-user limit enforcement
  const dup = evaluatePromoDiscount({
    promo: basePromo,
    companyId: "compA",
    subtotal: 4500,
    customerEmail: "USED@example.com",
    targetType: "COURSE",
    now,
  });
  assert.strictEqual(dup.valid, false);
  assert.strictEqual(dup.code, "PER_USER_LIMIT_REACHED");

  // Global redemption limit enforcement
  const capped = evaluatePromoDiscount({
    promo: { ...basePromo, redemptionCount: 10 },
    companyId: "compA",
    subtotal: 4500,
    customerEmail: "fresh@example.com",
    targetType: "COURSE",
    now,
  });
  assert.strictEqual(capped.valid, false);
  assert.strictEqual(capped.code, "GLOBAL_LIMIT_REACHED");

  // Target scope mismatch
  const wrongTarget = evaluatePromoDiscount({
    promo: basePromo,
    companyId: "compA",
    subtotal: 4500,
    customerEmail: "fresh@example.com",
    targetType: "DIGITAL",
    now,
  });
  assert.strictEqual(wrongTarget.valid, false);
  assert.strictEqual(wrongTarget.code, "TARGET_NOT_ELIGIBLE");

  // Tenant mismatch
  const wrongTenant = evaluatePromoDiscount({
    promo: basePromo,
    companyId: "compB",
    subtotal: 4500,
    customerEmail: "fresh@example.com",
    targetType: "COURSE",
    now,
  });
  assert.strictEqual(wrongTenant.valid, false);
  assert.strictEqual(wrongTenant.code, "TENANT_MISMATCH");

  // Fixed amount partial discount
  const fixed = evaluatePromoDiscount({
    promo: { ...basePromo, discountType: "FIXED_AMOUNT", discountValue: 500, applicableTargetType: "ALL" },
    companyId: "compA",
    subtotal: 2000,
    customerEmail: "fresh@example.com",
    targetType: "FITNESS",
    now,
  });
  assert.strictEqual(fixed.valid, true);
  assert.strictEqual(fixed.finalAmount, 1500);
  assert.strictEqual(fixed.isFreeOrder, false);
});

test("E8: Free-claim, promo validation, and admin complimentary grant APIs + UI are wired with RBAC", () => {
  const claimApi = fs.readFileSync(path.join(ROOT, "app", "api", "site", "[slug]", "access", "claim", "route.ts"), "utf8");
  assert.ok(claimApi.includes("validateAndPricePromoCode") && claimApi.includes("grantComplimentaryAccess"), "Storefront access/claim must validate promo codes and issue unified grants");

  const validateApi = fs.readFileSync(path.join(ROOT, "app", "api", "site", "[slug]", "offers", "validate", "route.ts"), "utf8");
  assert.ok(validateApi.includes("validateAndPricePromoCode"), "Storefront offers/validate must call validateAndPricePromoCode");

  const grantApi = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "entitlements", "grant", "route.ts"), "utf8");
  assert.ok(grantApi.includes("canAccessCompanyAdmin"), "Admin entitlements/grant API must enforce canAccessCompanyAdmin");
  assert.ok(grantApi.includes("revokeComplimentaryAccess"), "Admin entitlements/grant API must support revocation");

  const ebooksPage = fs.readFileSync(path.join(ROOT, "app", "admin", "[slug]", "ebooks", "page.tsx"), "utf8");
  assert.ok(ebooksPage.includes("ComplimentaryAccessPanel"), "Admin ebooks/digital hub must mount ComplimentaryAccessPanel");
});

test("E9: Storefront QuickBuy wires promo validation & free-claim bypass, and Courses/Fitness/Promotions admin UIs expose grants & limits", () => {
  const quickBuy = fs.readFileSync(path.join(ROOT, "components", "site", "shared", "UniversalQuickBuyDrawer.tsx"), "utf8");
  assert.ok(quickBuy.includes("/offers/validate"), "UniversalQuickBuyDrawer must call /offers/validate");
  assert.ok(quickBuy.includes("/access/claim"), "UniversalQuickBuyDrawer must call /access/claim for free/100%-off checkout");
  assert.ok(quickBuy.includes("Claim Free Access Now"), "UniversalQuickBuyDrawer must show Claim Free Access CTA when payable total is 0");

  const coursesAdmin = fs.readFileSync(path.join(ROOT, "app", "admin", "[slug]", "courses", "page.tsx"), "utf8");
  assert.ok(coursesAdmin.includes("ComplimentaryAccessPanel"), "Courses admin page must mount ComplimentaryAccessPanel");

  const fitnessAdmin = fs.readFileSync(path.join(ROOT, "app", "admin", "[slug]", "fitness-memberships", "page.tsx"), "utf8");
  assert.ok(fitnessAdmin.includes("ComplimentaryAccessPanel"), "Fitness memberships admin page must mount ComplimentaryAccessPanel");

  const promoModal = fs.readFileSync(path.join(ROOT, "app", "admin", "[slug]", "travel-promotions", "PromotionModal.tsx"), "utf8");
  assert.ok(
    promoModal.includes("maxRedemptions") &&
    promoModal.includes("perUserLimit") &&
    promoModal.includes("applicableTargetType"),
    "PromotionModal must expose maxRedemptions, perUserLimit, and applicableTargetType"
  );
});

// --- LAYER F: OVERFLOW & HYDRATION REGRESSION GUARDS ---
test("F1: Overflow-remediated layouts enforce overflow-x-clip on root shells", () => {
  const shells = [
    "CoursesLayout3/CoursesLayout3.tsx",
    "RestaurantLayout/RestaurantLayout.tsx",
    "SaaSLayout/SaaSLayout.tsx",
    "GhubaLayout/GhubaLayout.tsx",
  ];
  for (const rel of shells) {
    const c = fs.readFileSync(path.join(LAYOUTS_DIR, rel), "utf8");
    assert.ok(c.includes("overflow-x-clip"), `${rel} missing overflow-x-clip wrapper`);
  }
});

test("F2: Hydration-remediated components contain zero render-time Math.random() calls", () => {
  const files = [
    "RealEstateLayout/body/components/TrendingLocations/index.tsx",
    "FurnitureLayout/body/components/CategorySection/index.tsx",
    "FitnessLayout/body/components/LocationsSection/index.tsx",
    "TravelLayout/body/components/MobileAppPromoSection/index.tsx",
    "TravelLayout/body/components/TrendingLocationsSection/index.tsx",
  ];
  for (const rel of files) {
    const c = fs.readFileSync(path.join(LAYOUTS_DIR, rel), "utf8");
    assert.ok(!c.includes("Math.random()"), `${rel} still contains render-time Math.random()`);
  }
});

test("F3: Storefront SSR company-fetcher excludes unpublished draftConfig and caps heavy nested relations", () => {
  const fetcher = fs.readFileSync(path.join(ROOT, "lib", "company-fetcher.ts"), "utf8");
  assert.ok(!fetcher.includes("website: true"), "company-fetcher must explicitly select public website fields (never include draftConfig)");
  assert.ok(fetcher.includes("publishedConfig: true"), "company-fetcher must select publishedConfig");
  assert.ok(!fetcher.includes("courses: true") && !fetcher.includes("services: true"), "company-fetcher must cap courses and services with take limits");

  const loadStore = fs.readFileSync(path.join(ROOT, "lib", "loadStore.ts"), "utf8");
  assert.ok(loadStore.includes("item.description.length > 280"), "loadStore must trim oversized homepage listing descriptions for fast SSR");
});

test("F4: Zero 'use client' components import server-only prismadb or node:async_hooks", () => {
  const offenders: string[] = [];
  const scan = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === ".next") continue;
        scan(full);
      } else if (/\.(tsx?)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8").trimStart();
        if (
          (content.startsWith('"use client"') || content.startsWith("'use client'")) &&
          (content.includes("prismadb") || content.includes("node:async_hooks"))
        ) {
          offenders.push(path.relative(ROOT, full));
        }
      }
    }
  };
  scan(path.join(ROOT, "app"));
  scan(path.join(ROOT, "components"));
  assert.deepStrictEqual(offenders, [], `Client files importing prismadb/node:async_hooks: ${offenders.join(", ")}`);
});

// --- LAYER G: MASTER CERTIFICATION RELEASE GATE (56 NON-GHUBA THEMES) ---
test("G1: Event checkout, CompanyPortfolioLight blog detail, and Travel listing detail enforce companyId isolation and strip buyingPrice", () => {
  const evtCheckout = fs.readFileSync(path.join(APP_SITE_DIR, "events/checkout/[eventId]/page.tsx"), "utf8");
  assert.ok(evtCheckout.includes("...publicEventWhere(raw.id)"), "events/checkout/[eventId] must scope event query to the store with publicEventWhere(raw.id)");
  const publicEvents = fs.readFileSync(path.join(ROOT, "lib/events/publicEvents.ts"), "utf8");
  assert.ok(/publicEventWhere\(companyId: string\) \{\s*return \{ companyId,/.test(publicEvents), "publicEventWhere must filter by companyId");

  const cplBlog = fs.readFileSync(path.join(APP_SITE_DIR, "companyprofilelight/blog/[id]/page.tsx"), "utf8");
  assert.ok(cplBlog.includes("companyId: baseCompany.id"), "companyprofilelight/blog/[id] must scope blog query by companyId: baseCompany.id");

  const travelDetail = fs.readFileSync(path.join(APP_SITE_DIR, "travel/listings/[id]/page.tsx"), "utf8");
  assert.ok(travelDetail.includes("companyId: company.id"), "travel/listings/[id] must enforce companyId: company.id");
  assert.ok(!travelDetail.includes("buyingPrice: Number(listing.buyingPrice"), "travel/listings/[id] must strip buyingPrice before client serialization");
});

test("G2: Catch-all [...pageSlug] strictly guards Ghuba ProductList behind isGhubaMarketplace", () => {
  const catchAll = fs.readFileSync(path.join(APP_SITE_DIR, "[...pageSlug]/page.tsx"), "utf8");
  assert.ok(
    catchAll.includes('isGhubaStore && ["productlist", "ghuba/productlist", "products"].includes(currentSlug)'),
    "[...pageSlug] must not leak Ghuba ProductList to non-Ghuba tenants"
  );
  assert.ok(
    catchAll.includes('isGhuba && ["productlist", "ghuba/productlist", "products"].includes(currentSlug)'),
    "[...pageSlug] generateMetadata must not emit GHUBA siteType for non-Ghuba tenants"
  );
});

test("G3: Zero non-Ghuba checkout pages contain dead hardcoded $100 stubs or Swahili Fusion Platter mockups", () => {
  const checkouts = [
    "blog/checkout/page.tsx",
    "finance/checkout/page.tsx",
    "healthcare/checkout/page.tsx",
    "media/checkout/page.tsx",
    "other/checkout/page.tsx",
    "saas/checkout/page.tsx",
    "restaurent/checkoutFlow/page.tsx",
  ];
  for (const rel of checkouts) {
    const content = fs.readFileSync(path.join(APP_SITE_DIR, rel), "utf8");
    assert.ok(!content.includes("const total = 100"), `${rel} still has hardcoded total=100 stub`);
    assert.ok(!content.includes("Swahili Fusion Platter"), `${rel} still has hardcoded Swahili Fusion Platter mockup`);
  }
});

test("G4: Zero non-Ghuba contact pages contain fake setTimeout/alert('Message sent!') or support@yourstore.com placeholders", () => {
  const offenders: string[] = [];
  for (const entry of fs.readdirSync(APP_SITE_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "ghuba" || entry.name.startsWith("[")) continue;
    const f = path.join(APP_SITE_DIR, entry.name, "contact", "page.tsx");
    if (!fs.existsSync(f)) continue;
    const c = fs.readFileSync(f, "utf8");
    if (/Simulate API call|alert\('Message sent!'\)|support@yourstore\.com|TODO: integrate submission/i.test(c)) {
      offenders.push(entry.name);
    }
  }
  assert.deepStrictEqual(offenders, [], `Fake/disconnected contact pages found in: ${offenders.join(", ")}`);
});

test("G5: resolveVerticalTaxonomy maps all canonical non-Ghuba templates without falling through to uncategorized", () => {
  const mustMap = [
    { id: "services@v1", cat: "services", variant: "services", expected: "service-provider" },
    { id: "salon-bookings@v1", cat: "bookings", variant: "salon-bookings", expected: "salon-spa" },
    { id: "real-estate@v1", cat: "realestate", variant: "real-estate", expected: "real-estate" },
    { id: "furniture@v1", cat: "furniture", variant: "furniture", expected: "ecommerce" },
    { id: "fashion@v1", cat: "fashion", variant: "fashion", expected: "ecommerce" },
  ];
  for (const m of mustMap) {
    const res = resolveVerticalTaxonomy({ category: m.cat, variant: m.variant, website: { templateKey: m.id } });
    assert.strictEqual(res.verticalKey, m.expected, `${m.id} resolved to ${res.verticalKey} instead of ${m.expected}`);
  }
});

test("G6: Remediated BookStore, Agrovet, Courses3, Travel, PropertyManagement, and root non-Ghuba layout guards hold", () => {
  const bookGrid = fs.readFileSync(path.join(LAYOUTS_DIR, "EcommerceBookLayout/body/components/ProductShowcaseGrid/index.tsx"), "utf8");
  assert.ok(!bookGrid.includes("/babyecommerce/"), "EcommerceBookLayout ProductShowcaseGrid must not link to /babyecommerce/");
  assert.ok(!bookGrid.includes("Kids Pampers"), "EcommerceBookLayout ProductShowcaseGrid must not hardcode baby products");

  const agroCta = fs.readFileSync(path.join(LAYOUTS_DIR, "EcommerceAgrovetLayout/body/components/AgroCTA/FinalAgroCTA.tsx"), "utf8");
  assert.ok(agroCta.includes('buildUrl("/agrovetecommerce/products")'), "AgroCTA must use buildUrl('/agrovetecommerce/products')");

  const courses3Header = fs.readFileSync(path.join(LAYOUTS_DIR, "CoursesLayout3/header/Header.tsx"), "utf8");
  assert.ok(!courses3Header.includes("/admin/${user?.id}"), "CoursesLayout3 Header must not link to /admin/${user?.id}");

  const travelFooter = fs.readFileSync(path.join(LAYOUTS_DIR, "TravelLayout/footer/Footer.tsx"), "utf8");
  assert.ok(!travelFooter.includes("alert(`Subscribed:"), "TravelLayout Footer must not use stub alert() for newsletter");

  const siteLayout = fs.readFileSync(path.join(APP_SITE_DIR, "layout.tsx"), "utf8");
  assert.ok(siteLayout.includes('!isGhuba ? "overflow-x-clip" : ""'), "app/site/[slug]/layout.tsx must enforce overflow-x-clip for non-Ghuba storefronts");
});

test("G7: Permanent Theme Dependency Matrix exists and tracks all 56 non-Ghuba themes", () => {
  const matrixPath = path.join(ROOT, "docs", "THEME_CERTIFICATION_DEPENDENCY_MATRIX.json");
  assert.ok(fs.existsSync(matrixPath), "docs/THEME_CERTIFICATION_DEPENDENCY_MATRIX.json must exist");
  const json = JSON.parse(fs.readFileSync(matrixPath, "utf8"));
  assert.strictEqual(json.totalNonGhubaThemes, 56, `Expected 56 non-Ghuba themes in matrix, got ${json.totalNonGhubaThemes}`);
});

test("G8: /api/site/addresses enforces session auth & userId scope and zero non-Ghuba profile pages have stubbed address alert", () => {
  const addrRoute = fs.readFileSync(path.join(ROOT, "app", "api", "site", "addresses", "route.ts"), "utf8");
  assert.ok(addrRoute.includes("if (!userId) return NextResponse.json({ error: \"Unauthenticated\" }"), "/api/site/addresses GET must enforce session authentication");

  const offenders: string[] = [];
  for (const entry of fs.readdirSync(APP_SITE_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "ghuba" || entry.name.startsWith("[")) continue;
    const f = path.join(APP_SITE_DIR, entry.name, "profile", "page.tsx");
    if (!fs.existsSync(f)) continue;
    const c = fs.readFileSync(f, "utf8");
    if (c.includes("New address form goes here!")) offenders.push(entry.name);
  }
  assert.deepStrictEqual(offenders, [], `Stubbed address alert still present in: ${offenders.join(", ")}`);
});

test("G9: All 9 remediated ecommerce footers wrap links in buildUrl()", () => {
  const footers = [
    "EcommerceLayout/footer/Footer.tsx",
    "EcommerceGamingLayout/footer/Footer.tsx",
    "EcommerceHardwareLayout/footer/Footer.tsx",
    "EcommerceGroceriesLayout/footer/Footer.tsx",
    "EcommerceEarphonesLayout/footer/Footer.tsx",
    "EcommercePeanutsLayout/footer/Footer.tsx",
    "EcommercePetsLayout/footer/Footer.tsx",
    "EcommerceBookLayout/footer/Footer.tsx",
    "EcommerceAccessoriesLayout/footer/Footer.tsx",
  ];
  for (const rel of footers) {
    const c = fs.readFileSync(path.join(LAYOUTS_DIR, rel), "utf8");
    assert.ok(c.includes("buildUrl("), `${rel} must wrap footer links with buildUrl()`);
  }
});

test("G10: Vertical layout sections & footers use buildUrl() and safe DEF-014 staging seed script exists", () => {
  const verticalFiles = [
    "BarbershopBookingsLayout/footer/Footer.tsx",
    "DrycleaningBookingsLayout/footer/Footer.tsx",
    "FinanceLayout/footer/Footer.tsx",
    "FitnessLayout/footer/Footer.tsx",
    "FitnessLayout/body/components/FAQsSection/index.tsx",
    "CoursesLayout/body/components/AboutSection/index.tsx",
    "SaaSLayout/body/components/EnhancedFAQsSection/index.tsx",
    "SaaSLayout/body/components/EnhancedPricingSection/index.tsx",
    "RealEstateLayout/body/components/BlogSection/index.tsx",
    "CompanyPortfolioLayout/body/components/NewsSection/index.tsx",
    "TravelLayout/body/components/TrendingLocationsSection/index.tsx",
  ];
  for (const rel of verticalFiles) {
    const c = fs.readFileSync(path.join(LAYOUTS_DIR, rel), "utf8");
    assert.ok(c.includes("buildUrl("), `${rel} must wrap links with buildUrl()`);
  }
  const seedPath = path.join(ROOT, "scripts", "seed-missing-theme-demo-stores.ts");
  assert.ok(fs.existsSync(seedPath), "scripts/seed-missing-theme-demo-stores.ts must exist for DEF-014");
});

test("G11: next.config.js allows *.s3.amazonaws.com / placeholder image hosts and Travel DestinationCard calls useEditableContent()", () => {
  const nextCfg = fs.readFileSync(path.join(ROOT, "next.config.js"), "utf8");
  assert.ok(nextCfg.includes("*.s3.amazonaws.com"), "next.config.js must include *.s3.amazonaws.com remotePattern for legacy S3 store logos");
  assert.ok(nextCfg.includes("placehold.co"), "next.config.js must include placehold.co remotePattern");
  assert.ok(nextCfg.includes("ui-avatars.com"), "next.config.js must include ui-avatars.com remotePattern");

  const travelLoc = fs.readFileSync(path.join(LAYOUTS_DIR, "TravelLayout/body/components/TrendingLocationsSection/index.tsx"), "utf8");
  const cardIdx = travelLoc.indexOf("const DestinationCard");
  const hookIdx = travelLoc.indexOf("useEditableContent()", cardIdx);
  assert.ok(cardIdx >= 0 && hookIdx > cardIdx && hookIdx < cardIdx + 200, "DestinationCard must declare buildUrl via useEditableContent()");
});

test("G12: Public SSR StoreForm strips secret paymentSettings keys and canonical-builder strips https:// protocol prefixes (tenant + Ghuba)", () => {
  const transformed: any = transformCompanyToStoreForm({
    id: "507f1f77bcf86cd799439011",
    name: "SaaS & Web Apps",
    slug: "saas-web-apps",
    PaymentSettings: {
      id: "ps1",
      isMpesaEnabled: true,
      mpesaShortcode: "123456",
      mpesaPasskey: "SUPER_SECRET_PASSKEY",
      mpesaConsumerKey: "DARAJAKEY",
      mpesaConsumerSecret: "DARAJASECRET",
      isStripeEnabled: true,
      stripePublishableKey: "pk_live_123",
      stripeSecretKey: "sk_live_SECRET",
      isPaystackEnabled: true,
      paystackPublicKey: "pk_paystack_123",
      paystackSecretKey: "sk_paystack_SECRET",
      isPaypalEnabled: true,
      paypalClientId: "paypal_client_123",
      paypalSecret: "paypal_SECRET",
      ghubaApiKey: "ghuba_SECRET",
      mpesaSecret_encrypted: "enc_blob",
    },
  });
  const ps = transformed.paymentSettings || {};
  assert.strictEqual(ps.isMpesaEnabled, true);
  assert.strictEqual(ps.stripePublishableKey, "pk_live_123");
  assert.strictEqual(ps.paystackPublicKey, "pk_paystack_123");
  assert.strictEqual(ps.paypalClientId, "paypal_client_123");
  for (const forbidden of [
    "mpesaPasskey",
    "mpesaConsumerKey",
    "mpesaConsumerSecret",
    "stripeSecretKey",
    "paystackSecretKey",
    "paypalSecret",
    "ghubaApiKey",
    "mpesaSecret_encrypted",
  ]) {
    assert.strictEqual(ps[forbidden], undefined, `Public paymentSettings must NOT expose ${forbidden}`);
  }

  assert.strictEqual(cleanHost("https://www.saas-web-apps.ghuba.shop/"), "saas-web-apps.ghuba.shop");
  assert.strictEqual(cleanHost("http://www.ghuba.shop:443/products"), "ghuba.shop");
  assert.strictEqual(
    buildCanonicalUrl({
      siteType: "TENANT_STORE",
      tenant: { slug: "saas-web-apps", domain: "https://www.saas-web-apps.ghuba.shop" },
      path: "/",
    }),
    "https://saas-web-apps.ghuba.shop"
  );
  assert.strictEqual(
    buildCanonicalUrl({
      siteType: "GHUBA",
      tenant: { slug: "ghuba", domain: "https://www.ghuba.shop" },
      path: "/",
    }),
    "https://ghuba.shop"
  );
});

test("G13: Tenant SEO rejects polluted Ghuba/Aurum/placeholder titles and StoreForm trims bloated subcategories", () => {
  // Non-Ghuba tenant must NOT inherit polluted Ghuba SEO title/description
  const babyTitle = buildPageTitle({
    siteType: "TENANT_STORE",
    pageType: "HOME",
    tenant: { id: "1", slug: "baby-duka", name: "Baby Duka" },
    customSEO: { title: "Ghuba Online Marketplace | Shop Fashion, Electronics & Daily Essentials" },
  });
  assert.ok(babyTitle.includes("Baby Duka"), `Expected Baby Duka title, got: ${babyTitle}`);
  assert.ok(!babyTitle.includes("Ghuba"), `Tenant title must not leak Ghuba: ${babyTitle}`);

  // Non-Aurum tenant must NOT inherit polluted Aurum title
  const saasTitle = buildPageTitle({
    siteType: "TENANT_STORE",
    pageType: "HOME",
    tenant: { id: "2", slug: "saas-web-apps", name: "SaaS & Web Apps" },
    customSEO: { title: "Aurum Precious Metals Limited | Company Portfolio" },
  });
  assert.ok(saasTitle.includes("SaaS & Web Apps"), `Expected SaaS title, got: ${saasTitle}`);
  assert.ok(!saasTitle.includes("Aurum"), `Tenant title must not leak Aurum: ${saasTitle}`);

  // Placeholder title/description & placeholder taglines rejected
  const placeholderTitle = buildPageTitle({
    siteType: "TENANT_STORE",
    pageType: "HOME",
    tenant: { id: "3", slug: "book-store", name: "Book Store", tagline: "My Duka tagline" },
    customSEO: { title: "Page Title" },
  });
  assert.strictEqual(placeholderTitle, "Book Store — Official Storefront");

  const jamboTitle = buildPageTitle({
    siteType: "TENANT_STORE",
    pageType: "HOME",
    tenant: { id: "4", slug: "saas-web-apps", name: "SaaS & Web Apps", tagline: "the best jambo tron tag" },
  });
  assert.strictEqual(jamboTitle, "SaaS & Web Apps — Official Storefront");

  const babyDesc = buildPageDescription({
    siteType: "TENANT_STORE",
    pageType: "HOME",
    tenant: { id: "1", slug: "baby-duka", name: "Baby Duka" },
    customSEO: { description: "Discover great deals at Ghuba Online Marketplace. Shop top-quality electronics..." },
  });
  assert.ok(!babyDesc.includes("Ghuba Online Marketplace"), `Tenant description must not leak Ghuba: ${babyDesc}`);

  // Ghuba itself still keeps its Ghuba title
  const ghubaTitle = buildPageTitle({
    siteType: "GHUBA",
    pageType: "HOME",
    tenant: { id: "0", slug: "ghuba", name: "Ghuba" },
    customSEO: { title: "Ghuba Online Marketplace | Shop Fashion, Electronics & Daily Essentials" },
  });
  assert.ok(ghubaTitle.includes("Ghuba"), `Expected Ghuba title, got: ${ghubaTitle}`);

  // StoreCategory subcategory trimming caps count & strips bloated keywords/nested trees
  const bloatedSubs = Array.from({ length: 40 }, (_, i) => ({
    id: `sub-${i}`,
    name: `Sub ${i}`,
    slug: `sub-${i}`,
    keywords: ["a", "b", "c"],
    subcategories: [{ id: "nested" }],
    description: "x".repeat(250),
  }));
  const trimmed = transformCompanyToStoreForm({
    id: "cmp_trim",
    name: "Trim Test",
    slug: "trim-test",
    StoreCategory: [{ categoryId: "c1", displayName: "Cat 1", subcategories: bloatedSubs, sortOrder: 0, visible: true }],
  });
  const subs = trimmed.StoreCategory?.[0]?.subcategories || [];
  assert.strictEqual(subs.length, 24, "Subcategories should be capped at 24 on SSR");
  assert.strictEqual((subs[0] as any).keywords, undefined, "keywords should be stripped from SSR subcategories");
  assert.strictEqual((subs[0] as any).subcategories, undefined, "nested subcategories should be stripped");
  assert.ok((subs[0] as any).description.length <= 100, "subcategory description should be capped at 100 chars");
});

// --- LAYER H: PHASE 4 CERTIFICATION SECURITY, PARITY & RUNTIME REGRESSION GATE ---
test("H1: Event checkout enforces staff auth on cash/pos PAID bypass and scopes tickets by eventId + companyId", () => {
  const src = fs.readFileSync(path.join(ROOT, "app", "api", "events", "checkout", "route.ts"), "utf8");
  // Behaviour is covered by tests/event-ticketing-workflows.test.ts ("customers cannot claim a counter payment").
  assert.ok(src.includes("[...COUNTER_METHODS, ...DEFERRED_METHODS].includes(paymentMethod) && !isStaff"), "Missing staff auth gate for immediate POS/cash PAID settlement");
  const actor = fs.readFileSync(path.join(ROOT, "lib", "events", "checkoutActor.ts"), "utf8");
  assert.ok(actor.includes("verifyAuth(request)") && actor.includes("!access.isCustomer"), "Missing verified staff check for in-person/POS ticket settlement");
  assert.ok(src.includes("eventId,") && src.includes("dbEvent.companyId"), "Missing authoritative event/tenant ticket scoping");
});

test("H2: /api/admin/companies restricts to SUPER_ADMIN/GHUBA_ADMIN and parent dashboard enforces tenant + self-ownership", () => {
  const companiesSrc = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "companies", "route.ts"), "utf8");
  assert.ok(companiesSrc.includes("withApiHandler(handleGet"), "/api/admin/companies must use withApiHandler");
  assert.ok(companiesSrc.includes('allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"]'), "/api/admin/companies must restrict roles");

  const parentSrc = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "dashboard", "parent", "[slug]", "route.ts"), "utf8");
  assert.ok(parentSrc.includes("companyId: company.id"), "Parent dashboard must scope parent lookup by companyId");
  assert.ok(parentSrc.includes("parentUserId !== actor.id"), "Parent dashboard must enforce self-ownership for non-leadership roles");
});

test("H3: Course curriculum, company-events, and company-check-in admin APIs enforce resolveAuthorizedCompany & allowlisted updates", () => {
  const currSrc = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "courses", "[id]", "curriculum", "route.ts"), "utf8");
  assert.ok(currSrc.includes("params?.id || params?.courseId"), "Course curriculum must read params.id");
  assert.ok(currSrc.includes("resolveAuthorizedCompany"), "Course curriculum must enforce resolveAuthorizedCompany");
  assert.ok(currSrc.includes("where: { id: courseId, companyId }"), "Course curriculum must scope query by companyId");

  const evSrc = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "company-events", "[eventId]", "route.ts"), "utf8");
  assert.ok(evSrc.includes("resolveAuthorizedCompany"), "company-events must resolve tenant via resolveAuthorizedCompany");
  assert.ok(!evSrc.includes("...body,"), "company-events must not spread raw ...body into prisma.event.update");

  const ciSrc = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "company-check-in", "[registrationId]", "route.ts"), "utf8");
  assert.ok(ciSrc.includes("resolveAuthorizedCompany"), "company-check-in must resolve tenant via resolveAuthorizedCompany");
  assert.ok(ciSrc.includes("where: { id: registrationId, companyId }"), "company-check-in must scope registration by companyId");
});

test("H4: Baby PromoSection crash fixed, Automotive metadata uses TENANT_STORE, and Media LatestVideosSection removes dead demo links", () => {
  const promoSrc = fs.readFileSync(path.join(LAYOUTS_DIR, "EcommerceBabyLayout/body/components/PromoSection/index.tsx"), "utf8");
  assert.ok(!promoSrc.includes("${idx}"), "Baby PromoSection still references undefined idx");
  assert.ok(!promoSrc.includes("alt=<EditableElement"), "Baby PromoSection still has invalid JSX alt=<EditableElement");

  const autoSrc = fs.readFileSync(path.join(APP_SITE_DIR, "automotive/listings/[id]/page.tsx"), "utf8");
  assert.ok(!autoSrc.includes('siteType: "GHUBA"'), "Automotive listing metadata must not emit siteType: GHUBA");

  const mediaSrc = fs.readFileSync(path.join(LAYOUTS_DIR, "MediaLayout/body/components/LatestVideosSection/index.tsx"), "utf8");
  assert.ok(!mediaSrc.includes("/media/video/"), "Media LatestVideosSection must not link to dead /media/video/* demo paths");
  assert.ok(mediaSrc.includes('buildUrl("/feed")'), "Media LatestVideosSection must wire Short-Form Reels via buildUrl('/feed')");
});

test("H5: resolveVerticalTaxonomy resolves company-portfolio templates without falling through to uncategorized", () => {
  assert.strictEqual(resolveVerticalTaxonomy({ category: "corporate", variant: "dark", slug: "company-portfolio" }).verticalKey, "company-portfolio");
  assert.strictEqual(resolveVerticalTaxonomy({ category: "corporate", variant: "light", slug: "company-portfolio-light" }).verticalKey, "company-portfolio");
});

test("H6: All 80 vertical admin sidebar menus in CATEGORY_MENUS.ts have zero dead (404) /admin/[slug]/* links", () => {
  const { getCategoryMenus } = require("@/constant/CATEGORY_MENUS");
  const adminBase = path.join(ROOT, "app", "admin");
  const existingRoutes = new Set<string>();
  const walkAdminPages = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walkAdminPages(full);
      else if (/^page\.(tsx|ts|jsx|js)$/.test(e.name)) {
        const rel = path.relative(adminBase, path.dirname(full)).replace(/\\/g, "/");
        existingRoutes.add(rel ? `/admin/${rel}` : "/admin");
      }
    }
  };
  walkAdminPages(adminBase);

  const menus = getCategoryMenus("demo-slug");
  const dead: string[] = [];
  const checkItems = (items: any[]) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const href: string = item?.href || item?.path || "";
      if (href && !href.startsWith("http") && !href.startsWith("#")) {
        const clean = href.split("?")[0].replace(/\/+$/, "");
        const norm = clean.replace(/^\/admin\/demo-slug/, "/admin/[slug]");
        if (norm.startsWith("/admin/[slug]") && !existingRoutes.has(norm)) {
          dead.push(norm);
        }
      }
      if (Array.isArray(item?.subItems)) checkItems(item.subItems);
      if (Array.isArray(item?.children)) checkItems(item.children);
      if (Array.isArray(item?.items)) checkItems(item.items);
    }
  };
  for (const items of Object.values(menus as Record<string, any[]>)) {
    checkItems(items);
  }
  assert.deepStrictEqual([...new Set(dead)], [], `Dead admin sidebar links found: ${[...new Set(dead)].join(", ")}`);
});

test("H7: Groceries NewsletterSection strips support@yourstore.com fallback and staging seed covers saas@v1", () => {
  const grocSrc = fs.readFileSync(
    path.join(LAYOUTS_DIR, "EcommerceGroceriesLayout/body/components/NewsletterSection/NewsletterSection.tsx"),
    "utf8",
  );
  assert.ok(!grocSrc.includes("support@yourstore.com"), "Groceries NewsletterSection must not fall back to support@yourstore.com");

  const seedSrc = fs.readFileSync(path.join(ROOT, "scripts", "seed-missing-theme-demo-stores.ts"), "utf8");
  assert.ok(seedSrc.includes("saas-platform-demo") && seedSrc.includes("saas@v1"), "Staging seed must include saas@v1 demo store");
});

test("H8: /api/events-attendees enforces staff RBAC + resolveAuthorizedCompany tenant isolation on GET and PATCH", () => {
  const attSrc = fs.readFileSync(path.join(ROOT, "app", "api", "events-attendees", "route.ts"), "utf8");
  assert.ok(attSrc.includes("withApiHandler(handleGet"), "/api/events-attendees GET must use withApiHandler");
  assert.ok(attSrc.includes("withApiHandler(handlePatch"), "/api/events-attendees PATCH must use withApiHandler");
  assert.ok(attSrc.includes("resolveAuthorizedCompany"), "/api/events-attendees must enforce resolveAuthorizedCompany");
  assert.ok(attSrc.includes("event: { companyId }"), "/api/events-attendees PATCH must verify tenant ownership via event.companyId");
});

test("H9: /api/admin/companies-full-list restricts to SUPER_ADMIN/GHUBA_ADMIN and /api/shop/events/pay fails closed (410)", () => {
  const fullSrc = fs.readFileSync(path.join(ROOT, "app", "api", "admin", "companies-full-list", "route.ts"), "utf8");
  assert.ok(fullSrc.includes("withApiHandler(handleGet"), "/api/admin/companies-full-list must use withApiHandler");
  assert.ok(fullSrc.includes('allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"]'), "/api/admin/companies-full-list must restrict roles");

  const stubSrc = fs.readFileSync(path.join(ROOT, "app", "api", "shop", "events", "pay", "route.ts"), "utf8");
  assert.ok(stubSrc.includes("status: 410") && !stubSrc.includes("success: true"), "/api/shop/events/pay must fail closed (410)");
});

test("H10: Admin attendees, company-attendees, course-materials, and commission-rates enforce resolveAuthorizedCompany + tenant scoping", () => {
  const files = [
    "app/api/admin/attendees/route.ts",
    "app/api/admin/company-attendees/route.ts",
    "app/api/admin/company-attendees/[registrationId]/status/route.ts",
    "app/api/admin/course-materials/[id]/route.ts",
    "app/api/admin/commission-rates/[id]/route.ts",
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(src.includes("resolveAuthorizedCompany"), `${rel} must enforce resolveAuthorizedCompany`);
    assert.ok(src.includes("companyId"), `${rel} must scope Prisma queries by companyId`);
  }
});

test("H11: Authorized ADV-002 TillPaymentService enforces expectedCompanyId for store ADMINs while preserving SUPER_ADMIN/GHUBA_ADMIN", () => {
  const tillSrc = fs.readFileSync(path.join(ROOT, "lib", "payments", "tillService.ts"), "utf8");
  assert.ok(tillSrc.includes("expectedCompanyId?: string"), "TillPaymentService must declare optional expectedCompanyId");
  assert.ok(tillSrc.includes("FORBIDDEN_CROSS_TENANT_ORDER"), "TillPaymentService must reject cross-tenant orderId mutations");

  for (const rel of [
    "app/api/payments/till/admin-confirm/route.ts",
    "app/api/payments/till/reject/route.ts",
    "app/api/payments/mpesatill/admin/route.ts",
  ]) {
    const s = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(s.includes("expectedCompanyId"), `${rel} must pass expectedCompanyId for store ADMINs`);
    assert.ok(s.includes("FORBIDDEN_CROSS_TENANT_ORDER"), `${rel} must map cross-tenant error to HTTP 403`);
  }
});

test("H12: Course assignments and assignment questions admin [id] routes enforce resolveAuthorizedCompany + tenant scoping", () => {
  for (const rel of [
    "app/api/admin/course-assignments/[id]/route.ts",
    "app/api/admin/assignment-questions/[id]/route.ts",
  ]) {
    const s = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(s.includes("resolveAuthorizedCompany"), `${rel} must enforce resolveAuthorizedCompany`);
    assert.ok(s.includes("companyId"), `${rel} must scope GET/PATCH/DELETE by companyId`);
  }
});

test("H13: school@v1 is decoupled from CoursesLayout into dedicated SchoolLayout + SchoolSite with overflow-x-clip & buildUrl", () => {
  const schoolTpl = TEMPLATE_REGISTRY["school@v1"];
  assert.strictEqual(schoolTpl.shellLayout, "SchoolLayout", "school@v1 must use dedicated SchoolLayout");
  assert.strictEqual((schoolTpl as any).bodyComponent, "SchoolSite", "school@v1 must use dedicated SchoolSite");

  const requiredFiles = [
    "SchoolLayout/SchoolLayout.tsx",
    "SchoolLayout/header/Header.tsx",
    "SchoolLayout/footer/Footer.tsx",
    "SchoolLayout/body/SchoolSite.tsx",
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(LAYOUTS_DIR, rel)), `Missing ${rel}`);
  }
  const shellSrc = fs.readFileSync(path.join(LAYOUTS_DIR, "SchoolLayout/SchoolLayout.tsx"), "utf8");
  assert.ok(shellSrc.includes("overflow-x-clip"), "SchoolLayout must enforce overflow-x-clip");
  const siteSrc = fs.readFileSync(path.join(LAYOUTS_DIR, "SchoolLayout/body/SchoolSite.tsx"), "utf8");
  // The header, the footer and the page share their links, so none of them can drift.
  const linksSrc = fs.readFileSync(path.join(LAYOUTS_DIR, "SchoolLayout/schoolLinks.ts"), "utf8");
  assert.ok(linksSrc.includes("buildUrl("), "School links must be wrapped with buildUrl()");
  assert.ok(linksSrc.includes("/signin?callbackUrl="), "The Parent & Student Portal must lead to sign-in");
  for (const rel of requiredFiles.slice(1)) {
    const src = fs.readFileSync(path.join(LAYOUTS_DIR, rel), "utf8");
    assert.ok(src.includes("useSchoolLinks()"), `${rel} must use the shared school links`);
    assert.ok(src.includes("links.portal"), `${rel} must link to the Parent & Student Portal`);
    assert.ok(!src.includes('href="/school"'), `${rel} must not link to /school, which has no page`);
  }
});

runAllTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
