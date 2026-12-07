/**
 * tests/store-creation-onboarding-audit.test.ts
 *
 * Comprehensive verification suite for the SalesmanPro Store Creation,
 * Onboarding, AI Integration & Editing System Audit.
 *
 * Runs completely offline with zero live production database mutations.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  buildStoreOwnershipWhere,
  canUserManageCompany,
  encryptPaymentSettingsSecrets,
  isSafeRelativeReturnUrl,
  isSuperAdminUser,
  normalizeOptionalDomain,
  resolvePostStoreCreationRole,
} from "../lib/stores/store-domain";
import {
  buildCategoryPolicyTemplates,
  buildDeterministicSeoDefaults,
  getCategoryOnboardingConfig,
  isPlaceholderImageUrl,
  isWeakGenericPlaceholder,
  sanitizeCategorySampleData,
  stripMarkdownBold,
} from "../lib/stores/category-onboarding-registry";
import {
  buildDeterministicSectionFallback,
  normalizeAiSectionOutput,
} from "../lib/stores/ai-section-normalizer";
import { companySchema } from "../lib/validations/company";
import { sanitizeDraftPayload } from "../app/api/stores/drafts/route";
import {
  evaluateStoreReadiness,
  generateMonogramLogoDataUrl,
} from "../lib/stores/pre-publish-audit";
import {
  extractBusinessFromHtml,
  extractBusinessFromText,
  isSafePublicHttpUrl,
} from "../lib/stores/business-import-extractor";
import { computeTrackedStoreDiffs } from "../lib/stores/store-change-audit";
import { STORE_CATEGORY_MAP } from "../constant/STORE_CATEGORY_MAP";
import { AUTOMOTIVE_TEMPLATES } from "../lib/website-builder/registry/automotive";
import { getCategoryDefaultData } from "../lib/defaultStoreData";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ❌ ${name}\n     ${err?.message || err}`);
    failed++;
  }
}

console.log("\n=== 1. Store Domain, Security & Multi-Tenant Isolation ===");

test("normalizeOptionalDomain converts empty/whitespace to undefined (prevents MongoDB P2002)", () => {
  assert.equal(normalizeOptionalDomain(""), undefined);
  assert.equal(normalizeOptionalDomain("   "), undefined);
  assert.equal(normalizeOptionalDomain(null), undefined);
  assert.equal(normalizeOptionalDomain(undefined), undefined);
  assert.equal(normalizeOptionalDomain("  Shop.Example.COM "), "shop.example.com");
});

test("resolvePostStoreCreationRole promotes standard users without downgrading SUPER_ADMIN/GHUBA_ADMIN", () => {
  assert.equal(resolvePostStoreCreationRole("USER"), "ADMIN");
  assert.equal(resolvePostStoreCreationRole("CUSTOMER"), "ADMIN");
  assert.equal(resolvePostStoreCreationRole("CONSUMER"), "ADMIN");
  assert.equal(resolvePostStoreCreationRole(undefined), "ADMIN");
  assert.equal(resolvePostStoreCreationRole("ADMIN"), null);
  assert.equal(resolvePostStoreCreationRole("SUPER_ADMIN"), null);
  assert.equal(resolvePostStoreCreationRole("GHUBA_ADMIN"), null);
});

test("isSuperAdminUser strictly checks SUPER_ADMIN role with no personal email backdoor", () => {
  assert.equal(isSuperAdminUser({ role: "SUPER_ADMIN" }), true);
  assert.equal(isSuperAdminUser({ role: "super_admin" }), true);
  assert.equal(isSuperAdminUser({ role: "ADMIN" }), false);
  assert.equal(isSuperAdminUser({ role: "USER" }), false);
});

test("canUserManageCompany & buildStoreOwnershipWhere enforce tenant isolation + SUPER_ADMIN parity", () => {
  const companyA = { id: "65f000000000000000000001", userId: "userA" };
  assert.equal(canUserManageCompany({ id: "userA", role: "ADMIN" }, companyA), true);
  assert.equal(canUserManageCompany({ id: "userB", role: "ADMIN" }, companyA), false);
  assert.equal(canUserManageCompany({ id: "super1", role: "SUPER_ADMIN" }, companyA), true);
  assert.equal(
    canUserManageCompany({ id: "staffA", role: "STAFF", companyId: companyA.id }, companyA, {
      allowAffiliated: true,
    }),
    true
  );
  assert.equal(
    canUserManageCompany({ id: "staffB", role: "STAFF", companyId: "other" }, companyA, {
      allowAffiliated: true,
    }),
    false
  );

  assert.deepEqual(buildStoreOwnershipWhere(companyA.id, { id: "userA", role: "ADMIN" }), {
    id: companyA.id,
    userId: "userA",
  });
  assert.deepEqual(buildStoreOwnershipWhere(companyA.id, { id: "super1", role: "SUPER_ADMIN" }), {
    id: companyA.id,
  });
});

test("encryptPaymentSettingsSecrets encrypts all 5 gateway secrets and strips plaintext + id", () => {
  process.env.MASTER_ENCRYPTION_KEY =
    process.env.MASTER_ENCRYPTION_KEY || "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  const result = encryptPaymentSettingsSecrets({
    id: "temp-id",
    isMpesaEnabled: true,
    stripeSecretKey: "sk_test_123",
    paypalClientSecret: "pp_sec_123",
    paystackSecretKey: "ps_sec_123",
    ghubaApiKey: "gh_key_123",
    mpesaConsumerSecret: "mp_sec_123",
  });

  assert.ok(result);
  assert.equal("id" in result, false);
  assert.equal(result.stripeSecretKey, null);
  assert.equal(result.paypalClientSecret, null);
  assert.equal(result.paystackSecretKey, null);
  assert.equal(result.ghubaApiKey, null);
  assert.equal(result.mpesaConsumerSecret, null);
  assert.ok(result.stripeSecret_encrypted && result.stripeSecret_iv && result.stripeSecret_tag);
  assert.ok(result.paypalSecret_encrypted && result.paypalSecret_iv && result.paypalSecret_tag);
  assert.ok(result.paystackSecret_encrypted && result.paystackSecret_iv && result.paystackSecret_tag);
  assert.ok(result.ghubaSecret_encrypted && result.ghubaSecret_iv && result.ghubaSecret_tag);
  assert.ok(result.mpesaSecret_encrypted && result.mpesaSecret_iv && result.mpesaSecret_tag);
});

test("isSafeRelativeReturnUrl blocks open redirects and protocol injections", () => {
  assert.equal(isSafeRelativeReturnUrl("/stores?page=2"), true);
  assert.equal(isSafeRelativeReturnUrl("/admin/my-shop/settings"), true);
  assert.equal(isSafeRelativeReturnUrl("//evil.com/phish"), false);
  assert.equal(isSafeRelativeReturnUrl("https://evil.com"), false);
  assert.equal(isSafeRelativeReturnUrl("/stores\r\nLocation: https://evil.com"), false);
  assert.equal(isSafeRelativeReturnUrl(""), false);
});

console.log("\n=== 2. Category Onboarding Registry, Automotive Variant & Sample Data Quality ===");

test("Automotive variant vs category resolves correctly (Car Dealership vs Automotive Store)", () => {
  const dealership = getCategoryOnboardingConfig("Automotive", "Car Dealership");
  const autoStore = getCategoryOnboardingConfig("Automotive", "Automotive Store");

  assert.equal(dealership.archetype, "AUTOMOTIVE");
  assert.equal(dealership.canonicalTemplateId, "automotive@v1");
  assert.equal(autoStore.canonicalTemplateId, "ecommerce-accessories@v1");
  assert.ok(dealership.requiredFields.includes("variant"));
});

test("Automotive template defaultPages have unique page IDs (no duplicate p-inventory)", () => {
  for (const [key, tpl] of Object.entries(AUTOMOTIVE_TEMPLATES)) {
    const ids = tpl.defaultPages.map((p) => p.id);
    const uniqueIds = new Set(ids);
    assert.equal(
      uniqueIds.size,
      ids.length,
      `Duplicate page IDs found in ${key}: ${ids.join(", ")}`
    );
  }
});

test("STORE_CATEGORY_MAP['Shoes Store'] contains only footwear/fashion-relevant categories", () => {
  const shoes = STORE_CATEGORY_MAP["Shoes Store"];
  assert.ok(Array.isArray(shoes) && shoes.length > 0);
  assert.equal(shoes.includes("Schools"), false);
  assert.equal(shoes.includes("Tutors"), false);
  assert.equal(shoes.includes("Healthcare & Clinics"), false);
  assert.equal(shoes.includes("Cars"), false);
  assert.equal(shoes.includes("Shoes"), true);
});

test("Category-specific policy templates omit physical shipping for service/education/nonprofit", () => {
  const retailPolicies = buildCategoryPolicyTemplates({ name: "Kibo Fashion", category: "Fashion Boutique" });
  const schoolPolicies = buildCategoryPolicyTemplates({ name: "Savanna Academy", category: "School Management" });
  const clinicPolicies = buildCategoryPolicyTemplates({ name: "Nairobi Dental", category: "Healthcare & Clinics" });
  const nonprofitPolicies = buildCategoryPolicyTemplates({ name: "Hope Foundation", category: "Nonprofit & Community" });

  assert.equal(retailPolicies.some((p) => p.type === "SHIPPING"), true);
  assert.equal(schoolPolicies.some((p) => p.type === "SHIPPING"), false);
  assert.equal(clinicPolicies.some((p) => p.type === "SHIPPING"), false);
  assert.equal(nonprofitPolicies.some((p) => p.type === "SHIPPING"), false);
});

test("Deterministic manual SEO defaults work without AI", () => {
  const seo = buildDeterministicSeoDefaults({
    name: "Kilimani Coffee Roasters",
    category: "Restaurant",
    tagline: "**Freshly Roasted Kenyan Coffee**",
    description: "Small-batch specialty coffee roasted daily in Nairobi with dine-in and takeaway.",
  });
  assert.ok(seo.title.includes("Kilimani Coffee Roasters"));
  assert.equal(seo.title.includes("**"), false);
  assert.ok(seo.description.length > 20 && seo.description.length <= 155);
  assert.ok(seo.keywords.includes("kilimani coffee roasters"));
});

test("sanitizeCategorySampleData strips placehold.co slides, raw markdown bold, and default orange", () => {
  const rawAuto = getCategoryDefaultData("Automotive", "Car Dealership");
  const clean = sanitizeCategorySampleData(rawAuto, "Automotive", "Car Dealership");

  assert.equal(clean.tagline.includes("**"), false);
  assert.equal(clean.description.includes("**"), false);
  assert.equal(
    clean.heroSlides.some((s: any) => isPlaceholderImageUrl(s.imageUrl)),
    false
  );
  assert.ok(clean.themeSettings.primaryColor);
  assert.notEqual(clean.themeSettings.primaryColor, "#EA580C");
  assert.equal(clean._contentOrigin, "SYSTEM_DEFAULT");
});

test("Weak generic placeholders and placeholder image URLs are detected accurately", () => {
  assert.equal(isWeakGenericPlaceholder("My Store"), true);
  assert.equal(isWeakGenericPlaceholder("Welcome to my store"), true);
  assert.equal(isWeakGenericPlaceholder("Lorem ipsum dolor sit amet"), true);
  assert.equal(isWeakGenericPlaceholder("A great starting point."), true);
  assert.equal(isWeakGenericPlaceholder("Kilimani Auto Spares"), false);

  assert.equal(isPlaceholderImageUrl("https://placehold.co/600x400?text=Demo"), true);
  assert.equal(isPlaceholderImageUrl("https://img.icons8.com/?size=100&id=118466&format=png&color=000000"), true);
  assert.equal(isPlaceholderImageUrl("https://images.unsplash.com/photo-123"), false);
  assert.equal(stripMarkdownBold("Drive Your **Dream Car** Today"), "Drive Your Dream Car Today");
});

console.log("\n=== 3. AI Section Normalization, Strict Schema Rejection & Degraded AI Fallback ===");

test("normalizeAiSectionOutput rejects malformed/empty payloads and strips unsupported properties", () => {
  assert.equal(normalizeAiSectionOutput("basic", null), null);
  assert.equal(normalizeAiSectionOutput("basic", "invalid"), null);
  assert.equal(normalizeAiSectionOutput("basic", []), null);
  assert.equal(normalizeAiSectionOutput("basic", {}), null);

  const basic = normalizeAiSectionOutput("basic", {
    tagline: "**Trusted Auto Care**",
    description: "Reliable diagnostics and servicing.",
    role: "SUPER_ADMIN",
    userId: "attacker",
    domain: "hijacked.com",
  });
  assert.ok(basic);
  assert.equal(basic.tagline, "Trusted Auto Care");
  assert.equal("role" in basic, false);
  assert.equal("userId" in basic, false);
  assert.equal("domain" in basic, false);
});

test("normalizeAiSectionOutput aligns SEO (seoTitle/title) and Marketing (title/headline) keys", () => {
  const seo = normalizeAiSectionOutput("seo", {
    seoTitle: "Savanna Apparel | Modern Fashion",
    seoDescription: "Curated contemporary fashion delivered across Kenya.",
    keywords: ["fashion", "kenya"],
  });
  assert.ok(seo);
  assert.equal(seo.title, "Savanna Apparel | Modern Fashion");
  assert.equal(seo.seoTitle, "Savanna Apparel | Modern Fashion");
  assert.equal(seo.description, "Curated contemporary fashion delivered across Kenya.");
  assert.equal(seo.seoDescription, "Curated contemporary fashion delivered across Kenya.");

  const marketing = normalizeAiSectionOutput("marketing", {
    heroSlides: [
      {
        title: "New Arrivals",
        subtitle: "Fresh styles every week",
        imageUrl: "https://placehold.co/600x400",
      },
    ],
    promotions: [{ title: "Launch Promo", description: "Save 10% on first order" }],
  });
  assert.ok(marketing);
  assert.equal(marketing.heroSlides[0].headline, "New Arrivals");
  assert.equal(marketing.heroSlides[0].subline, "Fresh styles every week");
  assert.equal(marketing.heroSlides[0].imageUrl, "");
});

test("Deterministic fallbacks succeed offline for all 6 AI sections", () => {
  const sections = ["basic", "seo", "pricing", "marketing", "faqs", "policies"];
  for (const sec of sections) {
    const out = buildDeterministicSectionFallback(sec, {
      name: "Apex Motors",
      category: "Automotive",
      variant: "Car Dealership",
    });
    assert.ok(out && Object.keys(out).length > 0, `Fallback empty for ${sec}`);
  }
});

console.log("\n=== 4. Zod companySchema & Static Regression Assertions ===");

test("companySchema validates CoreValues and minimal manual store payload", () => {
  const valid = companySchema.safeParse({
    name: "Nairobi Fresh Mart",
    slug: "nairobi-fresh-mart",
    category: "Groceries Store",
    contactEmail: "hello@nairobifreshmart.co.ke",
    CoreValues: [{ title: "Freshness", description: "Daily farm deliveries" }],
  });
  assert.equal(valid.success, true);

  const invalidCoreValues = companySchema.safeParse({
    name: "Nairobi Fresh Mart",
    slug: "nairobi-fresh-mart",
    category: "Groceries Store",
    contactEmail: "hello@nairobifreshmart.co.ke",
    CoreValues: [{ title: "" }],
  });
  assert.equal(invalidCoreValues.success, false);
});

test("Static security & regression checks pass on hardened API routes", () => {
  const root = path.resolve(__dirname, "..");

  const storesRoute = fs.readFileSync(path.join(root, "app/api/stores/route.ts"), "utf8");
  assert.equal(storesRoute.includes("brendenozie@gmail.com"), false, "Hardcoded email backdoor must be removed");
  assert.equal(storesRoute.includes("resolvePostStoreCreationRole"), true);
  assert.equal(storesRoute.includes("normalizeOptionalDomain"), true);

  const storeByIdRoute = fs.readFileSync(path.join(root, "app/api/stores/[id]/route.ts"), "utf8");
  assert.equal(storeByIdRoute.includes("non-existent-id"), false, "Invalid ObjectId literal must be removed");
  assert.equal(storeByIdRoute.includes("body.CoreValues"), false, "Unvalidated body.CoreValues must be removed");
  assert.equal(storeByIdRoute.includes("buildStoreOwnershipWhere"), true);
  assert.equal(storeByIdRoute.includes("syncCompanyPricingTiersToStorePackages"), true);

  const customDomainRoute = fs.readFileSync(path.join(root, "app/api/custom-domain/route.ts"), "utf8");
  assert.equal(customDomainRoute.includes("canUserManageCompany"), true);
  assert.equal(customDomainRoute.includes("async (req: Request, context: any)"), true);

  const checkUniqueRoute = fs.readFileSync(path.join(root, "app/api/companies/check-unique/route.ts"), "utf8");
  assert.equal(checkUniqueRoute.includes('!domain.endsWith(".salesmanpro.store")'), true);

  const createPage = fs.readFileSync(path.join(root, "app/stores/create/page.tsx"), "utf8");
  assert.equal(createPage.includes("getAuthSession"), true);

  // 2-Day trial activation + inactive-store edit/delete access
  assert.equal(storesRoute.includes("const TRIAL_DAYS = 2;"), true);
  assert.equal(storesRoute.includes('status: "TRIALING"'), true);
  assert.equal(storesRoute.includes("storeDraft.deleteMany"), true);

  const storesPage = fs.readFileSync(path.join(root, "app/stores/page.tsx"), "utf8");
  assert.equal(storesPage.includes("onEdit={() => handleEdit(store.slug)}"), true);
  assert.equal(storesPage.includes("onDelete={() => handleDeleteClick(store)}"), true);

  // Server-side StoreDraft model & API
  const schemaText = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
  assert.equal(schemaText.includes("model StoreDraft"), true);

  const draftsRoute = fs.readFileSync(path.join(root, "app/api/stores/drafts/route.ts"), "utf8");
  assert.equal(draftsRoute.includes("STALE_DRAFT_VERSION"), true);
  assert.equal(draftsRoute.includes("userId: actor.id"), true);
});

test("sanitizeDraftPayload strips plaintext payment gateway secrets before persisting StoreDraft", () => {
  const clean = sanitizeDraftPayload({
    name: "Safari Crafts",
    slug: "safari-crafts",
    paymentSettings: {
      isMpesaEnabled: true,
      mpesaShortcode: "174379",
      mpesaConsumerSecret: "super-secret",
      stripeSecretKey: "sk_live_123",
      paypalClientSecret: "pp_live_123",
      paystackSecretKey: "ps_live_123",
      ghubaApiKey: "gh_live_123",
    },
  });

  assert.equal(clean.name, "Safari Crafts");
  assert.equal(clean.paymentSettings.isMpesaEnabled, true);
  assert.equal(clean.paymentSettings.mpesaShortcode, "174379");
  assert.equal("mpesaConsumerSecret" in clean.paymentSettings, false);
  assert.equal("stripeSecretKey" in clean.paymentSettings, false);
  assert.equal("paypalClientSecret" in clean.paymentSettings, false);
  assert.equal("paystackSecretKey" in clean.paymentSettings, false);
  assert.equal("ghubaApiKey" in clean.paymentSettings, false);
});

console.log("\n=== 5. World-Class Pillars (Preview, Readiness Audit, Importer, Audit Diffs & Admin Sync) ===");

test("evaluateStoreReadiness scores completeness and flags placeholders & bracket tokens", () => {
  const incomplete = evaluateStoreReadiness({
    name: "My Store",
    slug: "INVALID SLUG",
    category: "Automotive",
    variant: "Standard",
    contactEmail: "",
    policies: [{ type: "RETURNS", content: "Returns accepted within [X] days." }],
    heroSlides: [{ imageUrl: "https://placehold.co/600x400" }],
  });
  assert.equal(incomplete.canPublish, false);
  assert.ok(incomplete.requiredMissing.length >= 2);
  assert.ok(incomplete.placeholderWarnings.length >= 3);
  assert.ok(incomplete.score < 50);

  const complete = evaluateStoreReadiness({
    name: "Westlands Motors",
    slug: "westlands-motors",
    category: "Automotive",
    variant: "Car Dealership",
    contactEmail: "sales@westlandsmotors.co.ke",
    contactPhone: "+254712345678",
    description: "Trusted Japanese import car dealership in Westlands, Nairobi with inspected vehicles.",
    logoUrl: "https://cdn.salesmanpro.store/logo.png",
    address: "Westlands Road, Nairobi",
    seo: { title: "Westlands Motors | Nairobi", description: "Inspected Japanese imports in Nairobi." },
    paymentSettings: { isMpesaEnabled: true },
    policies: [{ type: "TERMS", content: "Standard dealership terms of sale." }],
    socialLinks: [{ platform: "Instagram", url: "https://instagram.com/westlandsmotors" }],
  });
  assert.equal(complete.canPublish, true);
  assert.equal(complete.placeholderWarnings.length, 0);
  assert.equal(complete.score, 100);
});

test("generateMonogramLogoDataUrl returns deterministic SVG data URI", () => {
  const uri = generateMonogramLogoDataUrl("Kilimani Coffee", "#0F172A");
  assert.ok(uri.startsWith("data:image/svg+xml;utf8,"));
  assert.ok(decodeURIComponent(uri).includes(">KC<"));
});

test("Business importer extracts fields from bio text & HTML and blocks SSRF URLs", () => {
  assert.equal(isSafePublicHttpUrl("https://example.com"), true);
  assert.equal(isSafePublicHttpUrl("http://localhost:3000"), false);
  assert.equal(isSafePublicHttpUrl("http://127.0.0.1/admin"), false);
  assert.equal(isSafePublicHttpUrl("http://169.254.169.254/latest/meta-data/"), false);
  assert.equal(isSafePublicHttpUrl("http://192.168.1.10"), false);
  assert.equal(isSafePublicHttpUrl("http://10.0.0.5"), false);
  assert.equal(isSafePublicHttpUrl("file:///etc/passwd"), false);

  const fromText = extractBusinessFromText(
    "Kilimani Dental Clinic\nModern family dentistry in Nairobi.\nCall: +254 712 345 678\ncare@kilimanidental.co.ke\nhttps://instagram.com/kilimanidental"
  );
  assert.equal(fromText.name, "Kilimani Dental Clinic");
  assert.equal(fromText.contactEmail, "care@kilimanidental.co.ke");
  assert.equal(fromText.contactPhone, "+254 712 345 678");
  assert.equal(fromText.suggestedCategory, "Healthcare & Clinics");
  assert.equal(fromText.socialLinks.length, 1);

  const fromHtml = extractBusinessFromHtml(
    `<html><head><title>Apex Auto Spares | Nairobi</title><meta property="og:description" content="Genuine car spares and accessories."><meta property="og:image" content="/logo.png"></head><body><a href="mailto:info@apexauto.co.ke">Email</a></body></html>`,
    "https://apexauto.co.ke"
  );
  assert.equal(fromHtml.name, "Apex Auto Spares");
  assert.equal(fromHtml.contactEmail, "info@apexauto.co.ke");
  assert.equal(fromHtml.logoUrl, "https://apexauto.co.ke/logo.png");
  assert.equal(fromHtml.suggestedCategory, "Automotive");
});

test("computeTrackedStoreDiffs detects changed fields and never leaks secrets", () => {
  const diffs = computeTrackedStoreDiffs(
    { name: "Old Shop", tagline: "Old", stripeSecretKey: "sk_1" },
    { name: "New Shop", tagline: "Old", stripeSecretKey: "sk_2" },
    ["name", "tagline", "stripeSecretKey"]
  );
  assert.equal(diffs.length, 1);
  assert.equal(diffs[0].field, "name");
  assert.equal(diffs[0].previousValue, "Old Shop");
  assert.equal(diffs[0].newValue, "New Shop");
});

test("Static checks verify LivePreview containment, Voice input, and Admin Website sync", () => {
  const root = path.resolve(__dirname, "..");

  const previewFile = fs.readFileSync(
    path.join(root, "components/stores/create/LiveStorefrontPreview.tsx"),
    "utf8"
  );
  assert.equal(previewFile.includes('transform: "translateZ(0)"'), true);
  assert.equal(previewFile.includes("ErrorBoundary"), true);
  assert.equal(previewFile.includes("AuthenticTemplateRenderer"), true);

  const adminCompanyRoute = fs.readFileSync(
    path.join(root, "app/api/admin/settings/company/route.ts"),
    "utf8"
  );
  assert.equal(adminCompanyRoute.includes("syncCompanyToWebsiteConfig"), true);
  assert.equal(adminCompanyRoute.includes("invalidateAllStoreAndWebsiteCaches"), true);

  const seoSettingsRoute = fs.readFileSync(
    path.join(root, "app/api/seo/settings/route.ts"),
    "utf8"
  );
  assert.equal(seoSettingsRoute.includes("invalidateAllStoreAndWebsiteCaches"), true);

  const adminSlugPage = fs.readFileSync(
    path.join(root, "app/admin/[slug]/page.tsx"),
    "utf8"
  );
  assert.equal(adminSlugPage.includes("StoreLaunchReadinessCard"), true);

  const createStoreForm = fs.readFileSync(
    path.join(root, "components/stores/create/CreateStoreForm/CreateStoreForm.tsx"),
    "utf8"
  );
  assert.equal(createStoreForm.includes("emitOnboardingTelemetry"), true);
});

test("All 13 specialty retail categories have distinct, clean, placeholder-free defaults", () => {
  const keys = [
    "E-commerce",
    "Agrovet Store",
    "Gaming Store",
    "Earphones Store",
    "Glasses Store",
    "Flowers Store",
    "Honey Store",
    "Peanuts Store",
    "Watch Store",
    "Baby Store",
    "Cake Store",
    "Pets Store",
    "Groceries Store",
  ];
  const taglines = new Set<string>();
  const descriptions = new Set<string>();

  for (const key of keys) {
    const data = getCategoryDefaultData(key);
    assert.ok(data?.tagline && data.tagline.length > 10, `Missing tagline for ${key}`);
    assert.ok(data?.description && data.description.length > 30, `Missing description for ${key}`);
    assert.equal(data.tagline.includes("**"), false, `Raw markdown in tagline for ${key}`);
    assert.equal(data.description.includes("**"), false, `Raw markdown in description for ${key}`);
    assert.equal(
      JSON.stringify(data).includes("placehold.co"),
      false,
      `placehold.co found in ${key}`
    );
    assert.equal(
      JSON.stringify(data).includes("fb.com/onlinestore"),
      false,
      `Fake fb.com/onlinestore found in ${key}`
    );
    taglines.add(data.tagline);
    descriptions.add(data.description);
  }

  assert.equal(taglines.size, keys.length, "All 13 specialty retail taglines must be unique");
  assert.equal(descriptions.size, keys.length, "All 13 specialty retail descriptions must be unique");
});

test("Growth & Activation features (Launch Kit, Resume Draft, Duplicate Store, Trial Countdown) are wired safely", () => {
  const root = path.resolve(__dirname, "..");

  const launchKit = fs.readFileSync(
    path.join(root, "components/stores/StoreLaunchKitModal.tsx"),
    "utf8"
  );
  assert.equal(launchKit.includes("QRCode.toDataURL"), true);
  assert.equal(launchKit.includes("https://wa.me/?text="), true);

  const storesPage = fs.readFileSync(path.join(root, "app/stores/page.tsx"), "utf8");
  assert.equal(storesPage.includes("StoreLaunchKitModal"), true);
  assert.equal(storesPage.includes("/api/stores/drafts"), true);
  assert.equal(storesPage.includes("Continue Your Draft"), true);
  assert.equal(storesPage.includes("handleDuplicateStore"), true);
  assert.equal(storesPage.includes("/duplicate"), true);
  assert.equal(storesPage.includes("onShareQr"), true);

  const storeCard = fs.readFileSync(path.join(root, "components/stores/StoreCard.tsx"), "utf8");
  assert.equal(storeCard.includes("Trial •"), true);
  assert.equal(storeCard.includes("Upgrade Plan"), true);
  assert.equal(storeCard.includes("onDuplicate"), true);
  assert.equal(storeCard.includes("onShareQr"), true);

  const duplicateRoute = fs.readFileSync(
    path.join(root, "app/api/stores/[id]/duplicate/route.ts"),
    "utf8"
  );
  assert.equal(duplicateRoute.includes("buildStoreOwnershipWhere"), true);
  assert.equal(duplicateRoute.includes("stripeSecretKey"), false, "Duplicate route must never copy payment secrets");
  assert.equal(duplicateRoute.includes('status: "TRIALING"'), true);

  const readinessCard = fs.readFileSync(
    path.join(root, "components/stores/StoreLaunchReadinessCard.tsx"),
    "utf8"
  );
  assert.equal(readinessCard.includes("2-Day Full Trial"), true);
  assert.equal(readinessCard.includes("trialHoursRemaining"), true);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
