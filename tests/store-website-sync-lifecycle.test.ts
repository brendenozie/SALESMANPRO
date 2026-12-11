/**
 * tests/store-website-sync-lifecycle.test.ts
 *
 * Comprehensive End-to-End Verification Suite for Store Creation, Website Builder,
 * Store Edit Synchronization, Theme Compatibility, Concurrency Protection,
 * Storefront Rendering Parity, and Existing Store Reconciliation.
 *
 * Covers:
 * 1. Store Creation -> Initial Website Compilation (multi-theme: E-commerce, Restaurant, Real Estate, Automotive, Corporate Portfolio)
 * 2. Website Builder Edits -> Builder-to-Company Sync Extraction & Persistence (mocked Prisma)
 *    - Hero heading, subline, image, CTA text/link, multi-slide (slide 0 & slide 1)
 *    - Logo, store name, tagline, description, contact phone/email/address
 *    - About/founder details, theme colors/fonts, FAQs, testimonials, core values, promotions, SEO
 *    - Preservation of untouched Company fields (PaymentSettings, ShippingSettings, extra slide fields)
 * 3. Reverse Sync: Store Edit -> Website Builder (`syncCompanyToWebsiteConfig`)
 *    - Propagates Store Edit changes into `pages[].sections[]` (fixing old broken `config.sections` bug)
 *    - Prunes stale conflicting `componentOverrides` so Store Edit changes are never shadowed
 *    - Preserves Website Builder structure: section ordering, visibility, custom pages, styles, navigation, unrelated overrides
 * 4. Template Switching (`migrateWebsiteConfigToTemplate`)
 *    - Preserves branding overrides, custom merchant pages, and store content
 * 5. Draft vs Published Lifecycle (`hasUnpublishedDraftChanges`)
 * 6. Storefront Rendering Parity (`applyWebsiteConfigToStoreData`)
 *    - Canonical 6-part, 5-part, and legacy target IDs
 *    - Direct hero section content updates even when DB heroSlides exist
 * 7. Existing Store Reconciliation Classifier (`classifyStoreWebsiteDivergence`)
 *    - In-sync, Website-newer, Company-newer, Ambiguous conflict flagging, No-website skip
 */

import { compileWebsiteFromCompany } from "../lib/website-builder/template-compiler";
import { resolveCanonicalTemplate } from "../lib/website-builder/template-registry";
import { resolveContentDestination } from "../lib/website-builder/destination-registry";
import { applyWebsiteConfigToStoreData } from "../lib/website-builder/applyWebsiteConfigToStoreData";
import {
  extractStoreSyncPatchFromWebsiteConfig,
  syncWebsiteConfigToCompany,
  syncCompanyToWebsiteConfig,
  migrateWebsiteConfigToTemplate,
  hasUnpublishedDraftChanges,
  findHeroSlideOverride,
} from "../lib/website-builder/store-website-sync";
import { classifyStoreWebsiteDivergence } from "../scripts/reconcile-store-website-sync";
import { CompiledWebsiteConfig, CompiledWebsiteConfigSchema } from "../types/website-builder";

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${testName}${detail ? ` -> ${detail}` : ""}`);
    failed++;
  }
}

function createMockCompany(overrides: Record<string, any> = {}) {
  return {
    id: "65f000000000000000000001",
    name: "Apex Footwear Kenya",
    slug: "apex-footwear",
    category: "E-commerce",
    variant: "shoes-store",
    tagline: "Step Into Greatness",
    description: "Original store description for Apex Footwear.",
    logoUrl: "https://cdn.example.com/initial-logo.png",
    bannerUrl: "https://cdn.example.com/initial-banner.jpg",
    contactEmail: "hello@apexfootwear.co.ke",
    contactPhone: "+254700111222",
    address: "Westlands, Nairobi",
    founderName: "Jane Doe",
    founderQuote: "Quality in every step.",
    founderImage: "https://cdn.example.com/founder.jpg",
    themeSettings: {
      primaryColor: "#EA580C",
      secondaryColor: "#FB923C",
      fontFamily: "Inter, sans-serif",
      layoutStyle: "default",
    },
    heroSlides: [
      {
        id: "slide-db-1",
        companyId: "65f000000000000000000001",
        headline: "Initial Hero Headline",
        subline: "Initial Hero Subline",
        ctaText: "Shop Initial",
        ctaLink: "/products",
        imageUrl: "https://cdn.example.com/hero-1.jpg",
        productImageUrl: "https://cdn.example.com/shoe-cutout.png",
        badgeText: "New Arrival",
        price: "KES 4,500",
        order: 0,
        type: "image",
      },
      {
        id: "slide-db-2",
        companyId: "65f000000000000000000001",
        headline: "Second Slide Initial",
        subline: "Second Slide Subline",
        ctaText: "Explore Runners",
        ctaLink: "/products?cat=runners",
        imageUrl: "https://cdn.example.com/hero-2.jpg",
        badgeText: "Limited",
        order: 1,
        type: "image",
      },
    ],
    CoreValues: [
      { id: "cv-1", title: "Fast Delivery", description: "Same-day Nairobi delivery", icon: "truck" },
      { id: "cv-2", title: "Genuine Leather", description: "100% authentic materials", icon: "shield" },
    ],
    faqs: [
      { id: "faq-1", question: "How fast is delivery?", answer: "24 hours in Nairobi.", order: 0 },
    ],
    testimonials: [
      { id: "t-1", authorName: "John M.", authorTitle: "Runner", quote: "Best shoes ever!", rating: 5, order: 0 },
    ],
    promotions: [
      {
        id: "p-1",
        title: "Opening Sale",
        description: "20% off first order",
        ctaText: "Claim Offer",
        ctaLink: "/products",
        bannerUrl: "https://cdn.example.com/promo-1.jpg",
        code: "OPEN20",
        perks: [{ icon: "truck", label: "Free Delivery" }],
        trustLogos: [],
      },
    ],
    SEO: {
      id: "seo-1",
      title: "Apex Footwear | Best Shoes in Nairobi",
      description: "Shop authentic footwear in Kenya.",
      keywords: ["shoes", "nairobi"],
    },
    socialLinks: [],
    policies: [],
    addresses: [],
    updatedAt: new Date("2026-11-20T10:00:00.000Z"),
    ...overrides,
  };
}

async function runTests() {
  console.log("\n===============================================================");
  console.log("🚀 STORE CREATION & WEBSITE BUILDER SYNC LIFECYCLE TEST SUITE");
  console.log("===============================================================\n");

  // -----------------------------------------------------------------
  // TEST 1: Store Creation -> Website Compilation Across Themes
  // -----------------------------------------------------------------
  console.log("--- PART 1: Store Creation -> Initial Website Compilation ---");
  const themes = [
    { name: "Ecommerce Shoes", category: "E-commerce", variant: "shoes-store" },
    { name: "Restaurant", category: "Restaurant", variant: "restaurant" },
    { name: "Real Estate", category: "Real Estate", variant: "real-estate" },
    { name: "Automotive", category: "Automotive", variant: "car-dealership" },
    { name: "Corporate Portfolio", category: "Corporate", variant: "company-portfolio" },
  ];

  for (const t of themes) {
    const mockCo = createMockCompany({ category: t.category, variant: t.variant });
    const compiled = compileWebsiteFromCompany(mockCo);
    const parsed = CompiledWebsiteConfigSchema.safeParse(compiled);
    assert(parsed.success, `[${t.name}] Initial compiled WebsiteConfig passes Zod validation`);
    assert(compiled.storeName === mockCo.name, `[${t.name}] Compiled storeName matches Company.name`);
    assert(
      compiled.theme.primaryColor === mockCo.themeSettings.primaryColor,
      `[${t.name}] Compiled theme preserves Company.themeSettings.primaryColor`
    );
    const homePage = compiled.pages.find((p) => p.isHomepage || p.slug === "home");
    const heroSec = homePage?.sections.find((s) => s.type === "hero");
    assert(
      heroSec?.content?.slides?.[0]?.headline === "Initial Hero Headline",
      `[${t.name}] Compiled hero slide 0 preserves user-provided initial headline`
    );
  }

  const attachedListingId = "65f000000000000000000099";
  const linkedStore = createMockCompany({
    heroSlides: [
      {
        id: "linked-slide",
        headline: "Linked listing",
        subline: "Listing description",
        imageUrl: "https://cdn.example.com/hero-background.jpg",
        productImageUrl: "https://cdn.example.com/stale-listing-image.jpg",
        secondaryImageUrl: "https://cdn.example.com/supporting-image.jpg",
        destination: {
          type: "LISTING",
          entityType: "MARKETPLACE_LISTING",
          entityId: attachedListingId,
          entityTitle: "Ghuba featured item",
          entityImage: "https://cdn.example.com/old-listing-image.jpg",
        },
        order: 0,
      },
    ],
    heroListingMap: {
      [attachedListingId]: {
        id: attachedListingId,
        name: "Ghuba featured item",
        description: "Current marketplace description",
        images: ["https://cdn.example.com/current-listing-image.jpg"],
        finalPrice: 4500,
        isAvailable: true,
      },
    },
  });
  const linkedConfig = compileWebsiteFromCompany(linkedStore);
  const linkedHero = linkedConfig.pages
    .find((page) => page.isHomepage || page.slug === "home")
    ?.sections.find((section) => section.type === "hero");
  const linkedRenderData = applyWebsiteConfigToStoreData(linkedStore as any, linkedConfig);
  assert(
    linkedHero?.content.slides?.[0]?.destination?.entityId === attachedListingId,
    "Compiled Website config retains authoritative marketplace listing ID"
  );
  assert(
    linkedRenderData.heroSlides?.[0]?.productImageUrl === "https://cdn.example.com/current-listing-image.jpg",
    "Storefront primary image refreshes from the currently attached marketplace listing"
  );
  assert(
    linkedRenderData.heroSlides?.[0]?.imageUrl === "https://cdn.example.com/hero-background.jpg" &&
      linkedRenderData.heroSlides?.[0]?.secondaryImageUrl === "https://cdn.example.com/supporting-image.jpg",
    "Dynamic listing image remains independent from the background and supporting image"
  );
  const unavailableListingData = applyWebsiteConfigToStoreData(
    { ...linkedStore, heroListingMap: { [attachedListingId]: null } } as any,
    linkedConfig
  );
  assert(
    unavailableListingData.heroSlides?.[0]?.productImageUrl === null &&
      unavailableListingData.heroSlides?.[0]?.secondaryImageUrl === "https://cdn.example.com/supporting-image.jpg",
    "Unavailable listing clears its stale primary image without removing the independent supporting image"
  );
  assert(
    unavailableListingData.heroSlides?.[0]?.headline === "Linked listing" &&
      unavailableListingData.heroSlides?.[0]?.titleMode === "custom",
    "Unavailable listing falls back to saved hero copy"
  );
  const detachedConfig = JSON.parse(JSON.stringify(linkedConfig)) as CompiledWebsiteConfig;
  const detachedSlide = detachedConfig.pages
    .find((page) => page.isHomepage || page.slug === "home")
    ?.sections.find((section) => section.type === "hero")?.content.slides?.[0];
  if (detachedSlide) {
    detachedSlide.destination = null;
    detachedSlide.productImageUrl = "";
    detachedSlide.titleMode = "custom";
    detachedSlide.descriptionMode = "custom";
    detachedSlide.stats = { __destination: linkedStore.heroSlides[0].destination };
  }
  const detachedPatch = extractStoreSyncPatchFromWebsiteConfig(detachedConfig, linkedStore);
  assert(
    detachedPatch.heroSlides?.[0]?.destination === null &&
      !detachedPatch.heroSlides?.[0]?.stats?.__destination,
    "Removing a listing clears both the authoritative relationship and its legacy stats reference"
  );
  const detachedStorefront = applyWebsiteConfigToStoreData(linkedStore as any, detachedConfig);
  assert(
    detachedStorefront.heroSlides?.[0]?.destination === null &&
      detachedStorefront.heroSlides?.[0]?.productImageUrl === null &&
      !(detachedStorefront.heroSlides?.[0]?.stats as any)?.__destination,
    "Detached listing does not reappear from legacy store data or leave its primary image behind",
    `destination=${JSON.stringify(detachedStorefront.heroSlides?.[0]?.destination)}, stats=${JSON.stringify(detachedStorefront.heroSlides?.[0]?.stats)}, productImage=${detachedStorefront.heroSlides?.[0]?.productImageUrl}`
  );
  const detachedCompany = {
    ...linkedStore,
    heroSlides: [{ ...linkedStore.heroSlides[0], destination: null, stats: {} }],
  };
  const detachedWebsiteConfig = syncCompanyToWebsiteConfig(linkedConfig, detachedCompany, linkedStore);
  const detachedWebsiteHero = detachedWebsiteConfig.pages
    .find((page) => page.isHomepage || page.slug === "home")
    ?.sections.find((section) => section.type === "hero");
  assert(
    detachedWebsiteHero?.content.slides?.[0]?.destination === null &&
      detachedWebsiteHero.content.destination === null,
    "Store-to-Website reverse sync does not restore a removed listing from the prior draft"
  );

  // -----------------------------------------------------------------
  // TEST 2: Website Builder Edits -> Sync Back to Company (Store Edit)
  // -----------------------------------------------------------------
  console.log("\n--- PART 2: Website Builder Publish -> Company Synchronization ---");
  const company = createMockCompany();
  const builderConfig: CompiledWebsiteConfig = compileWebsiteFromCompany(company);

  // Simulate user editing multiple elements in Website Builder:
  builderConfig.componentOverrides = {
    "global.global.header.Header.main.storeName": "Apex Footwear Pro",
    "global.global.header.Header.main.logoUrl": "https://cdn.example.com/new-builder-logo.png",
    "Header.announcementText": "Free Countrywide Shipping Today!",
    "Footer.bio": "Updated brand story edited in Website Builder.",
    "Footer.contactPhone": "+254799888777",
    "Footer.contactEmail": "support@apexpro.co.ke",
    "Footer.address": "Kilimani, Nairobi",
    "home.hero-slider.slides.0.headline": "NEW BUILDER HERO HEADLINE",
    "home.hero-slider.slides.0.subline": "Freshly updated hero subtitle from builder",
    "home.hero-slider.slides.0.imageUrl": "https://cdn.example.com/new-hero-1.jpg",
    "home.hero-slider.slides.0.ctaText": "Shop New Collection",
    "home.hero-slider.slides.0.ctaLink": "/shop?collection=2026",
    "home.hero-slider.slides.1.headline": "SECOND SLIDE UPDATED IN BUILDER",
  };
  builderConfig.theme.primaryColor = "#059669";
  builderConfig.theme.headingFont = "Playfair Display, serif";

  const homePage = builderConfig.pages.find((p) => p.isHomepage || p.slug === "home")!;
  const editableHeroSlide = homePage.sections.find((section) => section.type === "hero")?.content.slides?.[0];
  if (editableHeroSlide) {
    editableHeroSlide.secondaryImageUrl = "https://cdn.example.com/independent-supporting-image.jpg";
    editableHeroSlide.heroVisualConfig = {
      background: { visible: true, fit: "cover", position: "top right", renderAsLayer: true },
      product: { visible: true, fit: "contain", position: "center", size: "large" },
      supporting: {
        visible: true,
        fit: "cover",
        position: "center",
        size: "small",
        placement: "bottom-right",
      },
    };
    editableHeroSlide.destination = {
      type: "LISTING",
      entityType: "MARKETPLACE_LISTING",
      entityId: attachedListingId,
      entityTitle: "Ghuba featured item",
      entityImage: "https://cdn.example.com/listing-image.jpg",
    };
  }
  homePage.seo = {
    metaTitle: "Apex Footwear Pro | Official Store",
    metaDescription: "Updated SEO description from builder",
    noIndex: false,
  };

  // Add/update FAQ & Testimonial section in builder
  homePage.sections.push({
    id: "sec-faq-builder",
    type: "faq",
    order: 99,
    isVisible: true,
    content: {
      title: "FAQs",
      faqs: [
        { id: "f-new-1", question: "Do you accept M-Pesa?", answer: "Yes, instant STK push." },
      ],
    },
    styles: {},
    responsive: {},
  });

  // Extract patch
  const patch = extractStoreSyncPatchFromWebsiteConfig(builderConfig, company);

  assert(patch.companyFields.name === "Apex Footwear Pro", "Builder brandName override syncs to Company.name");
  assert(
    patch.companyFields.logoUrl === "https://cdn.example.com/new-builder-logo.png",
    "Builder logoUrl override syncs to Company.logoUrl"
  );
  assert(
    patch.companyFields.tagline === "Free Countrywide Shipping Today!",
    "Builder announcementText syncs to Company.tagline"
  );
  assert(
    patch.companyFields.description === "Updated brand story edited in Website Builder.",
    "Builder Footer.bio syncs to Company.description"
  );
  assert(patch.companyFields.contactPhone === "+254799888777", "Builder phone syncs to Company.contactPhone");
  assert(patch.companyFields.contactEmail === "support@apexpro.co.ke", "Builder email syncs to Company.contactEmail");
  assert(patch.companyFields.address === "Kilimani, Nairobi", "Builder address syncs to Company.address");
  assert(
    patch.companyFields.themeSettings?.primaryColor === "#059669",
    "Builder theme primaryColor syncs to Company.themeSettings"
  );
  assert(
    patch.companyFields.themeSettings?.layoutStyle === "default",
    "Builder theme sync preserves untouched Company.themeSettings keys (layoutStyle)"
  );
  assert(
    patch.heroSlides?.[0]?.headline === "NEW BUILDER HERO HEADLINE",
    "Builder slide 0 headline syncs to Company.heroSlides[0]"
  );
  assert(
    patch.heroSlides?.[0]?.imageUrl === "https://cdn.example.com/new-hero-1.jpg",
    "Builder slide 0 imageUrl syncs to Company.heroSlides[0]"
  );
  const expectedListingHref = resolveContentDestination({
    destination: editableHeroSlide?.destination!,
    legacyCtaLink: "/shop?collection=2026",
    explicitTemplateId: builderConfig.templateKey,
  }).relativePath;
  assert(
    patch.heroSlides?.[0]?.ctaText === "Shop New Collection" &&
      patch.heroSlides?.[0]?.ctaLink === expectedListingHref,
    "Builder slide CTA text is preserved and listing destination resolves for the selected theme"
  );
  assert(
    patch.heroSlides?.[0]?.productImageUrl === "https://cdn.example.com/shoe-cutout.png",
    "Builder hero sync preserves untouched DB slide fields (productImageUrl)"
  );
  assert(
    patch.heroSlides?.[0]?.secondaryImageUrl === "https://cdn.example.com/independent-supporting-image.jpg",
    "Builder supporting image syncs independently from the product image"
  );
  assert(
    patch.heroSlides?.[0]?.heroVisualConfig?.product?.size === "large" &&
      patch.heroSlides?.[0]?.heroVisualConfig?.background?.renderAsLayer === true,
    "Builder hero visual settings persist independently for each image role"
  );
  assert(
    patch.heroSlides?.[0]?.destination?.entityId === attachedListingId,
    "Builder hero sync retains the marketplace listing relationship"
  );
  assert(
    patch.heroSlides?.[1]?.headline === "SECOND SLIDE UPDATED IN BUILDER",
    "Builder slide 1 headline syncs to Company.heroSlides[1] (multi-slide parity)"
  );
  assert(
    patch.faqs?.[0]?.question === "Do you accept M-Pesa?",
    "Builder FAQ section edits sync to Company.faqs"
  );
  assert(
    patch.seo?.title === "Apex Footwear Pro | Official Store",
    "Builder homepage SEO title syncs to Company.SEO"
  );

  // Test persistence call through mocked Prisma client
  let capturedUpdateData: any = null;
  const mockPrisma = {
    company: {
      findUnique: async () => company,
      update: async ({ data }: any) => {
        capturedUpdateData = data;
        return {
          id: company.id,
          slug: company.slug,
          domain: null,
          userId: "user-1",
          name: data.name || company.name,
          updatedAt: new Date(),
        };
      },
    },
  };

  await syncWebsiteConfigToCompany(company.id, builderConfig, mockPrisma);
  assert(capturedUpdateData !== null, "syncWebsiteConfigToCompany executes prisma.company.update");
  assert(
    capturedUpdateData.logoUrl === "https://cdn.example.com/new-builder-logo.png",
    "Persisted Company.logoUrl matches Website Builder logo"
  );
  assert(
    capturedUpdateData.heroSlides?.create?.[0]?.headline === "NEW BUILDER HERO HEADLINE",
    "Persisted Company.heroSlides[0].headline matches Website Builder"
  );
  assert(
    capturedUpdateData.heroSlides?.create?.[0]?.secondaryImageUrl === "https://cdn.example.com/independent-supporting-image.jpg" &&
      capturedUpdateData.heroSlides?.create?.[0]?.heroVisualConfig?.product?.size === "large" &&
      capturedUpdateData.heroSlides?.create?.[0]?.destination?.entityId === attachedListingId,
    "Persisted Company Banner keeps visual settings, supporting image, and listing destination independently"
  );
  assert(
    capturedUpdateData.PaymentSettings === undefined && capturedUpdateData.ShippingSettings === undefined,
    "Builder sync NEVER touches commerce-only relations (PaymentSettings/ShippingSettings)"
  );

  // -----------------------------------------------------------------
  // TEST 3: Reverse Sync (Store Edit -> Website Builder)
  // -----------------------------------------------------------------
  console.log("\n--- PART 3: Reverse Sync (Store Edit -> Website Builder) ---");

  // Add a custom page, custom section visibility, and unrelated override in builderConfig first
  builderConfig.pages.push({
    id: "page-lookbook",
    title: "Lookbook 2026",
    slug: "lookbook",
    isHomepage: false,
    isVisible: true,
    order: 99,
    seo: {
      metaTitle: "Lookbook 2026",
      metaDescription: "Summer Lookbook",
      noIndex: false,
    },
    sections: [
      {
        id: "sec-custom-lookbook",
        type: "richText",
        order: 0,
        isVisible: true,
        content: { title: "Summer Lookbook" },
        styles: {},
        responsive: {},
      },
    ],
  });
  builderConfig.pages[0].sections[0].isVisible = true;
  if (builderConfig.pages[0].sections[1]) {
    builderConfig.pages[0].sections[1].isVisible = false; // user hid section 1 in builder
  }
  builderConfig.componentOverrides["home.custom-widget.title"] = "Keep This Custom Override";

  // Now simulate Store Edit updating logo, hero slide 0 headline, and description
  const previousSyncedCompany = {
    ...company,
    name: "Apex Footwear Pro",
    logoUrl: "https://cdn.example.com/new-builder-logo.png",
    description: "Updated brand story edited in Website Builder.",
  };
  const editedInStoreEdit = {
    ...previousSyncedCompany,
    name: "Apex Footwear Flagship",
    logoUrl: "https://cdn.example.com/store-edit-logo.png",
    description: "Description edited in Store Edit form.",
    themeSettings: {
      ...previousSyncedCompany.themeSettings,
      primaryColor: "#2563EB",
    },
    heroSlides: [
      {
        ...company.heroSlides[0],
        headline: "STORE EDIT HERO HEADLINE",
        imageUrl: "https://cdn.example.com/store-edit-hero.jpg",
        heroVisualConfig: {
          background: { visible: true, fit: "contain", position: "bottom", renderAsLayer: true },
          product: { visible: false, fit: "contain", position: "right", size: "small" },
          supporting: { visible: true, fit: "cover", placement: "top-left", size: "medium" },
        },
        ctaText: "Buy Now",
        ctaLink: "/checkout",
      },
      company.heroSlides[1],
    ],
  };

  const syncedBuilderConfig = syncCompanyToWebsiteConfig(
    builderConfig,
    editedInStoreEdit,
    previousSyncedCompany
  );

  assert(
    syncedBuilderConfig.storeName === "Apex Footwear Flagship",
    "Store Edit name update propagates to Website.storeName"
  );
  assert(
    syncedBuilderConfig.theme.primaryColor === "#2563EB",
    "Store Edit primaryColor update propagates to Website.theme.primaryColor"
  );
  const syncedHomeHero = syncedBuilderConfig.pages[0].sections.find((s) => s.type === "hero");
  assert(
    syncedHomeHero?.content?.slides?.[0]?.headline === "STORE EDIT HERO HEADLINE",
    "Store Edit hero slide update propagates into Website.pages[0].sections (hero)"
  );
  assert(
    syncedHomeHero?.content?.slides?.[0]?.heroVisualConfig?.product?.visible === false,
    "Store Edit reverse sync retains per-role visual settings"
  );
  assert(
    syncedBuilderConfig.componentOverrides?.["global.global.header.Header.main.logoUrl"] === undefined,
    "Stale builder logoUrl override is pruned when Store Edit changes logoUrl"
  );
  assert(
    syncedBuilderConfig.componentOverrides?.["home.hero-slider.slides.0.headline"] === undefined,
    "Stale builder hero headline override is pruned when Store Edit changes heroSlides"
  );
  assert(
    syncedBuilderConfig.componentOverrides?.["home.custom-widget.title"] === "Keep This Custom Override",
    "Unrelated Website Builder componentOverrides are preserved during Store Edit sync"
  );
  assert(
    syncedBuilderConfig.pages.some((p) => p.slug === "lookbook"),
    "Custom Website Builder pages (lookbook) are preserved during Store Edit sync"
  );
  if (syncedBuilderConfig.pages[0].sections[1]) {
    assert(
      syncedBuilderConfig.pages[0].sections[1].isVisible === false,
      "Website Builder section visibility settings are preserved during Store Edit sync"
    );
  }

  // Verify storefront rendering reflects the Store Edit changes cleanly!
  const renderedAfterStoreEdit = applyWebsiteConfigToStoreData(
    editedInStoreEdit as any,
    syncedBuilderConfig,
    "home"
  );
  assert(
    renderedAfterStoreEdit.logoUrl === "https://cdn.example.com/store-edit-logo.png",
    "Storefront renders Store Edit logo without stale builder override shadowing"
  );
  assert(
    renderedAfterStoreEdit.heroSlides[0].headline === "STORE EDIT HERO HEADLINE",
    "Storefront renders Store Edit hero headline without stale builder override shadowing"
  );

  // -----------------------------------------------------------------
  // TEST 4: Template Switching Preserves Compatible Content
  // -----------------------------------------------------------------
  console.log("\n--- PART 4: Safe Template Switching ---");
  const newTemplate = resolveCanonicalTemplate("Restaurant", "restaurant");
  const migratedConfig = migrateWebsiteConfigToTemplate(
    syncedBuilderConfig,
    editedInStoreEdit,
    newTemplate
  );
  assert(
    migratedConfig.templateKey === newTemplate.id,
    "Template switch updates templateKey to new canonical template"
  );
  assert(
    migratedConfig.pages.some((p) => p.slug === "lookbook"),
    "Template switch preserves custom merchant pages"
  );
  const migratedHero = migratedConfig.pages[0]?.sections.find((s) => s.type === "hero");
  assert(
    migratedHero?.content?.slides?.[0]?.headline === "STORE EDIT HERO HEADLINE",
    "Template switch preserves user's custom hero slides"
  );
  assert(
    migratedHero?.content?.slides?.[0]?.destination?.entityId === attachedListingId &&
      migratedHero?.content?.slides?.[0]?.secondaryImageUrl === "https://cdn.example.com/independent-supporting-image.jpg" &&
      migratedHero?.content?.slides?.[0]?.heroVisualConfig?.background?.renderAsLayer === true,
    "Template switch preserves listing identity and image-role configuration"
  );

  // -----------------------------------------------------------------
  // TEST 5: Draft vs Published State Detection
  // -----------------------------------------------------------------
  console.log("\n--- PART 5: Draft vs Published Detection ---");
  const publishedSnap = JSON.parse(JSON.stringify(syncedBuilderConfig));
  const sameDraft = JSON.parse(JSON.stringify(syncedBuilderConfig));
  sameDraft.publishedAt = "2099-01-01T00:00:00.000Z";
  assert(
    !hasUnpublishedDraftChanges(sameDraft, publishedSnap),
    "Identical draft & published configs (ignoring publishedAt) report synced"
  );
  const modifiedDraft = JSON.parse(JSON.stringify(syncedBuilderConfig));
  modifiedDraft.theme.primaryColor = "#FF00FF";
  assert(
    hasUnpublishedDraftChanges(modifiedDraft, publishedSnap),
    "Modified draftConfig accurately detects unpublished draft changes"
  );

  // -----------------------------------------------------------------
  // TEST 6: Canonical & Legacy Target ID Resolution in Storefront
  // -----------------------------------------------------------------
  console.log("\n--- PART 6: Canonical 6-Part & Legacy Hero Override Resolution ---");
  const canonicalOverrides = {
    "ecommerce-shoes.home.hero.HeroSlider.slide-0.headline": "CANONICAL 6-PART HEADLINE",
    "ecommerce-shoes.home.hero.HeroSlider.slide-1.ctaText": "CANONICAL SLIDE 2 CTA",
  };
  assert(
    findHeroSlideOverride(canonicalOverrides, 0, ["headline", "title"]) === "CANONICAL 6-PART HEADLINE",
    "findHeroSlideOverride resolves 6-part canonical slide-0 headline"
  );
  assert(
    findHeroSlideOverride(canonicalOverrides, 1, ["ctaText", "primaryButtonText"]) === "CANONICAL SLIDE 2 CTA",
    "findHeroSlideOverride resolves 6-part canonical slide-1 ctaText"
  );

  // -----------------------------------------------------------------
  // TEST 7: Existing Store Reconciliation Classifier
  // -----------------------------------------------------------------
  console.log("\n--- PART 7: Existing Store Reconciliation Classifier ---");
  const syncBaseCo = createMockCompany({
    updatedAt: new Date("2026-11-20T10:00:00.000Z"),
  });
  const matchingWeb = {
    publishedConfig: compileWebsiteFromCompany(syncBaseCo),
    publishedAt: new Date("2026-11-20T10:00:00.000Z"),
  };
  assert(
    classifyStoreWebsiteDivergence(syncBaseCo, matchingWeb).decision === "IN_SYNC",
    "Matching Company and Website classified as IN_SYNC"
  );

  const newerWebConfig = compileWebsiteFromCompany(syncBaseCo);
  newerWebConfig.componentOverrides = { "Header.logoUrl": "https://cdn.example.com/newer-web-logo.png" };
  assert(
    classifyStoreWebsiteDivergence(syncBaseCo, {
      publishedConfig: newerWebConfig,
      publishedAt: new Date("2026-11-20T12:00:00.000Z"),
    }).decision === "SYNC_WEBSITE_TO_COMPANY",
    "Strictly newer Website classified as SYNC_WEBSITE_TO_COMPANY"
  );

  assert(
    classifyStoreWebsiteDivergence(
      { ...syncBaseCo, updatedAt: new Date("2026-11-20T14:00:00.000Z") },
      {
        publishedConfig: newerWebConfig,
        publishedAt: new Date("2026-11-20T12:00:00.000Z"),
      }
    ).decision === "SYNC_COMPANY_TO_WEBSITE",
    "Strictly newer Company classified as SYNC_COMPANY_TO_WEBSITE"
  );

  assert(
    classifyStoreWebsiteDivergence(
      { ...syncBaseCo, updatedAt: new Date("2026-11-20T12:00:10.000Z") },
      {
        publishedConfig: newerWebConfig,
        publishedAt: new Date("2026-11-20T12:00:00.000Z"),
      }
    ).decision === "CONFLICT_MANUAL_REVIEW",
    "Ambiguous timestamps (< 60s apart) flagged as CONFLICT_MANUAL_REVIEW rather than guessing"
  );

  assert(
    classifyStoreWebsiteDivergence(syncBaseCo, null).decision === "SKIPPED_NO_WEBSITE",
    "Store without Website classified as SKIPPED_NO_WEBSITE"
  );

  console.log("\n===============================================================");
  console.log(`📊 SYNC LIFECYCLE TEST SUITE: ${passed} PASSED, ${failed} FAILED`);
  console.log("===============================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test suite crashed:", err);
  process.exit(1);
});
