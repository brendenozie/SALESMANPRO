/**
 * tests/destination-linking-system.test.ts
 *
 * Comprehensive verification suite for the Theme-Aware Content Linking & Destination
 * Management System across all 57 SalesmanPro themes and business verticals.
 */

import assert from "assert";
import fs from "fs";
import path from "path";
import { TEMPLATE_REGISTRY } from "@/lib/website-builder/template-registry";
import {
  getAllThemeDestinationProfiles,
  getThemeDestinationProfile,
  resolveContentDestination,
  checkThemeDestinationCompatibility,
  validateDestinationClient,
  isSafeCustomUrl,
} from "@/lib/website-builder/destination-registry";
import { extractListingId } from "@/lib/ghuba-slug";
import { applyWebsiteConfigToStoreData } from "@/lib/website-builder/applyWebsiteConfigToStoreData";
import { migrateWebsiteConfigToTemplate } from "@/lib/website-builder/store-website-sync";
import { applyDestinationQueryFilters } from "@/lib/website-builder/apply-list-destination-filters";
import { ContentDestination } from "@/types/website-builder";

const APP_SITE_DIR = path.join(process.cwd(), "app", "site", "[slug]");
const SAMPLE_ID_1 = "664a38f123456789abcdef01";
const SAMPLE_ID_2 = "664a38f123456789abcdef02";

let passed = 0;
let failed = 0;
const tests: Array<{ name: string; fn: () => void }> = [];

function test(name: string, fn: () => void) {
  tests.push({ name, fn });
}

// 1. Registry completeness & disk route verification
test("1. All 57 canonical templates have a ThemeDestinationProfile and verified [id] routes on disk", () => {
  const profiles = getAllThemeDestinationProfiles();
  const templateIds = Object.keys(TEMPLATE_REGISTRY);
  assert.ok(templateIds.length >= 57, `Expected >= 57 templates, got ${templateIds.length}`);

  const missingRoutes: string[] = [];
  for (const tid of templateIds) {
    const profile = profiles[tid];
    assert.ok(profile, `Missing profile for ${tid}`);
    for (const decl of Object.values(profile.detailRoutes)) {
      if (!decl || !decl.enabled) continue;
      // Convert routePattern "/ecommerceshoes/products/[id]" -> app/site/[slug]/ecommerceshoes/products/[id]/page.tsx
      const rel = decl.routePattern.replace(/^\/+/, "");
      const pageFile = path.join(APP_SITE_DIR, ...rel.split("/"), "page.tsx");
      if (!fs.existsSync(pageFile)) {
        missingRoutes.push(`${tid}: ${decl.routePattern} (missing ${pageFile})`);
      }
    }
  }
  assert.deepStrictEqual(missingRoutes, [], `Missing disk [id] routes:\n${missingRoutes.join("\n")}`);
});

// 2. Vertical-specific dynamic [id] resolution + token round-trip
test("2. Resolves vertical-specific [id] routes and round-trips tokenized IDs via extractListingId", () => {
  const cases: Array<{
    templateId: string;
    dest: ContentDestination;
    expectedPrefix: string;
    tokenized: boolean;
  }> = [
    {
      templateId: "ecommerce-shoes@v1",
      dest: { type: "PRODUCT", entityType: "PRODUCT", entityId: SAMPLE_ID_1, entityTitle: "Air Max 90" },
      expectedPrefix: "/site/kicks-ke/ecommerceshoes/products/air-max-90--",
      tokenized: true,
    },
    {
      templateId: "automotive@v1",
      dest: { type: "VEHICLE", entityType: "VEHICLE", entityId: SAMPLE_ID_1, entityTitle: "Toyota Prado" },
      expectedPrefix: "/site/kicks-ke/automotive/listings/toyota-prado--",
      tokenized: true,
    },
    {
      templateId: "real-estate@v1",
      dest: { type: "PROPERTY", entityType: "PROPERTY", entityId: SAMPLE_ID_1, entityTitle: "Karen Villa" },
      expectedPrefix: "/site/kicks-ke/realestate/listings/karen-villa--",
      tokenized: true,
    },
    {
      templateId: "property-management@v1",
      dest: { type: "PROPERTY", entityType: "PROPERTY", entityId: SAMPLE_ID_1, entityTitle: "Kilimani Loft" },
      expectedPrefix: "/site/kicks-ke/propertymanagement/listings/kilimani-loft--",
      tokenized: true,
    },
    {
      templateId: "bookings@v1",
      dest: { type: "SERVICE", entityType: "SERVICE", entityId: SAMPLE_ID_1, entityTitle: "Deep Tissue Massage" },
      expectedPrefix: "/site/kicks-ke/bookings/listings/deep-tissue-massage--",
      tokenized: true,
    },
    {
      templateId: "company-portfolio@v1",
      dest: { type: "SERVICE", entityType: "SERVICE", entityId: SAMPLE_ID_1, entityTitle: "Cloud Audit" },
      expectedPrefix: "/site/kicks-ke/companyprofile/services/cloud-audit--",
      tokenized: true,
    },
    {
      templateId: "company-portfolio@v1",
      dest: { type: "BLOG", entityType: "BLOG", entityId: SAMPLE_ID_1, entityTitle: "2026 Tech Trends" },
      expectedPrefix: "/site/kicks-ke/companyprofile/blog/2026-tech-trends--",
      tokenized: true,
    },
    {
      templateId: "restaurant@v1",
      dest: { type: "MENU_ITEM", entityType: "MENU_ITEM", entityId: SAMPLE_ID_1, entityTitle: "Nyama Choma Platter" },
      expectedPrefix: "/site/kicks-ke/restaurent/products/nyama-choma-platter--",
      tokenized: true,
    },
    {
      templateId: "events@v1",
      dest: { type: "EVENT", entityType: "EVENT", entityId: SAMPLE_ID_1, entityTitle: "Nairobi Jazz Night" },
      expectedPrefix: "/site/kicks-ke/events/products/nairobi-jazz-night--",
      tokenized: true,
    },
    {
      templateId: "courses@v1",
      dest: { type: "COURSE", entityType: "COURSE", entityId: SAMPLE_ID_1, entityTitle: "Fullstack TypeScript" },
      expectedPrefix: "/site/kicks-ke/courses/products/fullstack-typescript--",
      tokenized: true,
    },
    {
      templateId: "fitness@v1",
      dest: { type: "COURSE", entityType: "COURSE", entityId: SAMPLE_ID_1, entityTitle: "HIIT Bootcamp" },
      expectedPrefix: "/site/kicks-ke/fitness/programs/hiit-bootcamp--",
      tokenized: true,
    },
    {
      templateId: "travel@v1",
      dest: { type: "DESTINATION", entityType: "DESTINATION", entityId: SAMPLE_ID_1, entitySlug: "maasai-mara" },
      expectedPrefix: "/site/kicks-ke/travel/destinations/maasai-mara",
      tokenized: false,
    },
    {
      templateId: "fashion@v1",
      dest: { type: "PACKAGE", entityType: "PACKAGE", entityId: SAMPLE_ID_1, entitySlug: "summer-bundle" },
      expectedPrefix: "/site/kicks-ke/packages/summer-bundle",
      tokenized: false,
    },
  ];

  for (const c of cases) {
    const res = resolveContentDestination({
      destination: c.dest,
      explicitTemplateId: c.templateId,
      tenantSlug: "kicks-ke",
      host: "localhost:3000",
    });
    assert.ok(
      res.url.startsWith(c.expectedPrefix),
      `[${c.templateId}] Expected url "${res.url}" to start with "${c.expectedPrefix}"`
    );
    if (c.tokenized) {
      const idParam = res.url.split("/").pop() || "";
      assert.strictEqual(
        extractListingId(idParam),
        SAMPLE_ID_1,
        `[${c.templateId}] Token round-trip failed for "${idParam}"`
      );
    }
  }
});

// 3. Subdomain host routing omits /site/[slug] prefix
test("3. Tenant subdomain routing omits /site/[slug] prefix while preserving theme path", () => {
  const res = resolveContentDestination({
    destination: { type: "PRODUCT", entityType: "PRODUCT", entityId: SAMPLE_ID_1, entityTitle: "Leather Boots" },
    explicitTemplateId: "ecommerce-shoes@v1",
    tenantSlug: "kicks-ke",
    host: "kicks-ke.salesmanpro.store",
  });
  assert.ok(res.url.startsWith("/ecommerceshoes/products/leather-boots--"), `Got ${res.url}`);
  assert.ok(!res.url.includes("/site/"), `Subdomain URL should not contain /site/: ${res.url}`);
});

// 4. Category, Collection, Store Page, and Custom URL safety
test("4. Resolves Category, Collection, Store Page, and rejects unsafe javascript: Custom URLs", () => {
  const catRes = resolveContentDestination({
    destination: { type: "CATEGORY", categorySlug: "sneakers", entityTitle: "Sneakers" },
    explicitTemplateId: "ecommerce-shoes@v1",
    tenantSlug: "kicks-ke",
    host: "localhost:3000",
  });
  assert.strictEqual(catRes.url, "/site/kicks-ke/ecommerceshoes/products?category=sneakers");

  const colRes = resolveContentDestination({
    destination: { type: "COLLECTION", collectionId: SAMPLE_ID_2, entityTitle: "Summer Drop" },
    explicitTemplateId: "fashion@v1",
    tenantSlug: "zara-ke",
    host: "localhost:3000",
  });
  assert.strictEqual(colRes.url, `/site/zara-ke/fashionecommerce/products?collection=${SAMPLE_ID_2}`);

  const pageRes = resolveContentDestination({
    destination: { type: "STORE_PAGE", pageSlug: "about", pageType: "ABOUT" },
    explicitTemplateId: "automotive@v1",
    tenantSlug: "motors-ke",
    host: "localhost:3000",
  });
  assert.strictEqual(pageRes.url, "/site/motors-ke/automotive/about");

  assert.strictEqual(isSafeCustomUrl("javascript:alert(1)"), false);
  assert.strictEqual(isSafeCustomUrl("https://salesmanpro.store/promo"), true);
  const unsafeRes = resolveContentDestination({
    destination: { type: "CUSTOM_URL", customUrl: "javascript:alert(1)" },
    explicitTemplateId: "ecommerce-shoes@v1",
    tenantSlug: "kicks-ke",
    host: "localhost:3000",
  });
  assert.strictEqual(unsafeRes.url, "/site/kicks-ke/ecommerceshoes/products");
  assert.ok(unsafeRes.isFallback);
});

// 5. Theme compatibility & non-destructive theme migration
test("5. Theme switching preserves destinations, warns on incompatible types, and re-resolves routes", () => {
  const vehicleDest: ContentDestination = {
    type: "VEHICLE",
    entityType: "VEHICLE",
    entityId: SAMPLE_ID_1,
    entityTitle: "Range Rover Sport",
  };

  const compat = checkThemeDestinationCompatibility(vehicleDest, "ecommerce-shoes@v1");
  assert.strictEqual(compat.compatible, false);
  assert.strictEqual(compat.status, "UNSUPPORTED_ENTITY_TYPE");
  assert.ok(compat.warnings.length > 0);

  const productDest: ContentDestination = {
    type: "PRODUCT",
    entityType: "PRODUCT",
    entityId: SAMPLE_ID_1,
    entityTitle: "Classic Loafer",
  };
  const migrated = migrateWebsiteConfigToTemplate(
    {
      templateKey: "ecommerce-shoes@v1",
      storeName: "My Store",
      storeSlug: "my-store",
      pages: [
        {
          id: "p-home",
          slug: "home",
          title: "Home",
          isHomepage: true,
          isVisible: true,
          order: 0,
          sections: [
            {
              id: "hero",
              type: "hero",
              isVisible: true,
              order: 0,
              content: {
                slides: [{ id: "s1", headline: "Hello", ctaLink: "/ecommerceshoes/products/old", destination: productDest }],
              },
            },
            {
              id: "promo",
              type: "ctaBanner",
              isVisible: true,
              order: 1,
              content: {
                title: "Sale",
                buttonUrl: "/ecommerceshoes/products/old",
                destination: productDest,
              },
            },
          ],
        },
      ],
      componentOverrides: {
        "home.hero.HeroSlider.slides.0.destination": productDest,
      },
    } as any,
    { id: "507f1f77bcf86cd799439011", name: "My Store", slug: "my-store" },
    TEMPLATE_REGISTRY["fashion@v1"]
  );

  const newHome = migrated.pages.find((p) => p.isHomepage);
  const newHero = newHome?.sections.find((s) => s.type === "hero");
  const newPromo = newHome?.sections.find((s) => s.type === "ctaBanner");
  assert.deepStrictEqual(newHero?.content.slides[0].destination, productDest);
  assert.ok(
    newHero?.content.slides[0].ctaLink.startsWith("/fashionecommerce/products/classic-loafer--"),
    `Expected re-resolved fashion route, got ${newHero?.content.slides[0].ctaLink}`
  );
  assert.deepStrictEqual(newPromo?.content.destination, productDest);
  assert.ok(
    newPromo?.content.buttonUrl.startsWith("/fashionecommerce/products/classic-loafer--"),
    `Expected re-resolved promo route, got ${newPromo?.content.buttonUrl}`
  );
  assert.deepStrictEqual(migrated.componentOverrides["home.hero.HeroSlider.slides.0.destination"], productDest);
});

// 6. applyWebsiteConfigToStoreData resolves Hero & Promo destinations dynamically
test("6. applyWebsiteConfigToStoreData resolves heroSlides and promotions destinations to active theme route", () => {
  const dest: ContentDestination = {
    type: "SERVICE",
    entityType: "SERVICE",
    entityId: SAMPLE_ID_2,
    entityTitle: "Full Detailing",
  };
  const baseStore: any = {
    id: "507f1f77bcf86cd799439011",
    name: "Pro Garage",
    slug: "pro-garage",
    category: "Professional Services",
    variant: "Company Portfolio",
    heroSlides: [
      {
        id: "h1",
        headline: "Book Detailing",
        ctaText: "Book Now",
        ctaLink: "/products",
        stats: { __destination: dest },
      },
    ],
    promotions: [
      {
        id: "pr1",
        title: "Weekend Offer",
        ctaText: "Claim",
        ctaLink: "/products",
        destination: dest,
      },
    ],
  };

  const applied = applyWebsiteConfigToStoreData(
    baseStore,
    { templateKey: "company-portfolio@v1", pages: [], componentOverrides: {} },
    "home"
  );

  assert.ok(
    applied.heroSlides[0].ctaLink?.startsWith("/companyprofile/services/full-detailing--"),
    `Hero ctaLink should resolve to companyprofile/services, got ${applied.heroSlides[0].ctaLink}`
  );
  assert.ok(
    applied.promotions[0].ctaLink?.startsWith("/companyprofile/services/full-detailing--"),
    `Promo ctaLink should resolve to companyprofile/services, got ${applied.promotions[0].ctaLink}`
  );
});

// 7. Client-side validation diagnostics
test("7. validateDestinationClient detects missing IDs, invalid URLs, and legacy fallbacks", () => {
  const missingId = validateDestinationClient({ type: "PRODUCT" }, null, "ecommerce-shoes@v1");
  assert.strictEqual(missingId.status, "MISSING_ENTITY_ID");
  assert.strictEqual(missingId.valid, false);

  const badUrl = validateDestinationClient({ type: "CUSTOM_URL", customUrl: "javascript:void(0)" }, null, "ecommerce-shoes@v1");
  assert.strictEqual(badUrl.status, "INVALID_CUSTOM_URL");
  assert.strictEqual(badUrl.valid, false);

  const legacy = validateDestinationClient(null, "/ecommerceshoes/products", "ecommerce-shoes@v1");
  assert.strictEqual(legacy.status, "LEGACY_LINK_FALLBACK");
  assert.strictEqual(legacy.valid, true);

  const valid = validateDestinationClient(
    { type: "PRODUCT", entityType: "PRODUCT", entityId: SAMPLE_ID_1, entityTitle: "Sneaker" },
    null,
    "ecommerce-shoes@v1"
  );
  assert.strictEqual(valid.status, "VALID");
  assert.strictEqual(valid.valid, true);
});

// 8. Multi-item promo entityIds routing
test("8. Multi-item entityIds resolves to theme list route with ?ids= query parameter", () => {
  const multiRes = resolveContentDestination({
    destination: {
      type: "PRODUCT",
      entityType: "PRODUCT",
      entityId: SAMPLE_ID_1,
      entityIds: [SAMPLE_ID_1, SAMPLE_ID_2],
      entityTitle: "2 items selected",
    },
    explicitTemplateId: "ecommerce-shoes@v1",
    tenantSlug: "kicks-ke",
    host: "localhost:3000",
  });
  assert.strictEqual(
    multiRes.url,
    `/site/kicks-ke/ecommerceshoes/products?ids=${encodeURIComponent(`${SAMPLE_ID_1},${SAMPLE_ID_2}`)}`
  );
});

// 9. List page query filter helper (?ids= & ?collection=)
test("9. applyDestinationQueryFilters applies ?ids= and ?collection= filters cleanly without clobbering category OR", () => {
  const where1: Record<string, any> = { companyId: "c1" };
  const r1 = applyDestinationQueryFilters(where1, { ids: `${SAMPLE_ID_1},${SAMPLE_ID_2},invalid` });
  assert.deepStrictEqual(where1.id, { in: [SAMPLE_ID_1, SAMPLE_ID_2] });
  assert.strictEqual(r1.idsFilter, `${SAMPLE_ID_1},${SAMPLE_ID_2},invalid`);

  const where2: Record<string, any> = { companyId: "c1", OR: [{ category: { equals: "shoes" } }] };
  applyDestinationQueryFilters(where2, { collection: SAMPLE_ID_2 });
  assert.ok(Array.isArray(where2.AND), "Should append collection OR into AND when category OR already exists");
});

async function main() {
  console.log("\n=== SalesmanPro Theme-Aware Destination Linking System Tests ===\n");
  for (const t of tests) {
    try {
      t.fn();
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

main();
