/**
 * tests/test-all-27-vertical-dashboards.ts
 *
 * Comprehensive end-to-end audit and validation test suite for:
 * 1. All 27 business verticals in the SalesmanPro multi-tenant platform
 * 2. Pre-seeded DB companies with non-sample slugs (flourishhub, pflourishhub, security-services-2, etc.)
 * 3. Arbitrary merchant company slugs resolved purely via canonical taxonomy (category + variant + templateKey)
 */

import { PrismaClient } from "@prisma/client";
import { resolveVerticalTaxonomy, CanonicalVerticalKey } from "@/lib/vertical-dashboard-resolver";

const prisma = new PrismaClient();

const TARGET_VERTICALS: {
  index: number;
  slug: string;
  expectedVerticalKey: CanonicalVerticalKey;
  expectedMenuCategory: string;
}[] = [
  { index: 1, slug: "service-provider", expectedVerticalKey: "service-provider", expectedMenuCategory: "Service Provider" },
  { index: 2, slug: "blog-content", expectedVerticalKey: "blog-content", expectedMenuCategory: "Blog & Content" },
  { index: 3, slug: "educational-online-courses", expectedVerticalKey: "school-management", expectedMenuCategory: "School Management" },
  { index: 4, slug: "nonprofit-community", expectedVerticalKey: "nonprofit-community", expectedMenuCategory: "Nonprofit & Community" },
  { index: 5, slug: "restaurant-food-delivery", expectedVerticalKey: "restaurant-food-delivery", expectedMenuCategory: "Restaurant & Food Delivery" },
  { index: 6, slug: "event-ticketing", expectedVerticalKey: "event-ticketing", expectedMenuCategory: "Event & Ticketing" },
  { index: 7, slug: "real-estate", expectedVerticalKey: "real-estate", expectedMenuCategory: "Real Estate" },
  { index: 8, slug: "healthcare-clinics", expectedVerticalKey: "healthcare-clinics", expectedMenuCategory: "Healthcare & Clinics" },
  { index: 9, slug: "media-entertainment", expectedVerticalKey: "media-entertainment", expectedMenuCategory: "Media & Entertainment" },
  { index: 10, slug: "finance-legal", expectedVerticalKey: "finance-legal", expectedMenuCategory: "Finance & Legal" },
  { index: 11, slug: "automotive", expectedVerticalKey: "automotive", expectedMenuCategory: "Car Dealership" },
  { index: 12, slug: "travel-tourism", expectedVerticalKey: "travel-tourism", expectedMenuCategory: "Travel & Tourism" },
  { index: 13, slug: "fitness-wellness", expectedVerticalKey: "fitness-wellness", expectedMenuCategory: "Fitness & Wellness" },
  { index: 14, slug: "booking", expectedVerticalKey: "booking", expectedMenuCategory: "Booking & Appointments" },
  { index: 15, slug: "portfolio-personal-branding", expectedVerticalKey: "portfolio-personal-branding", expectedMenuCategory: "Portfolio & Personal Branding" },
  { index: 16, slug: "security-services", expectedVerticalKey: "security-services", expectedMenuCategory: "Security Services" },
  { index: 17, slug: "logistics", expectedVerticalKey: "logistics", expectedMenuCategory: "Delivery & Logistics" },
  { index: 18, slug: "barbershop", expectedVerticalKey: "barbershop", expectedMenuCategory: "Barbershop" },
  { index: 19, slug: "property-management", expectedVerticalKey: "property-management", expectedMenuCategory: "Property Management" },
  { index: 20, slug: "drycleaning", expectedVerticalKey: "drycleaning", expectedMenuCategory: "Drycleaning" },
  { index: 21, slug: "aurum-precious-metals-limitedl", expectedVerticalKey: "company-portfolio", expectedMenuCategory: "Company Portfolio" },
  { index: 22, slug: "automotive-2", expectedVerticalKey: "automotive-2", expectedMenuCategory: "Car Dealership 2" },
  { index: 23, slug: "executive-coach", expectedVerticalKey: "executive-coach", expectedMenuCategory: "Consultant & Coach" },
  { index: 24, slug: "public-speaking", expectedVerticalKey: "public-speaking", expectedMenuCategory: "Public Speaking" },
  { index: 25, slug: "consultant-coach", expectedVerticalKey: "consultant-coach", expectedMenuCategory: "Consultant & Coach" },
  { index: 26, slug: "delivery-logistics", expectedVerticalKey: "delivery-logistics", expectedMenuCategory: "Delivery & Logistics" },
  { index: 27, slug: "automotive store", expectedVerticalKey: "automotive-store", expectedMenuCategory: "Automotive Store" },
];

const PRE_SEEDED_DB_COMPANIES: {
  slug: string;
  expectedVerticalKey: CanonicalVerticalKey;
  expectedMenuCategory: string;
}[] = [
  { slug: "flourishhub", expectedVerticalKey: "executive-coach", expectedMenuCategory: "Consultant & Coach" },
  { slug: "flourishhub-3", expectedVerticalKey: "executive-coach", expectedMenuCategory: "Consultant & Coach" },
  { slug: "pflourishhub", expectedVerticalKey: "public-speaking", expectedMenuCategory: "Public Speaking" },
  { slug: "flourishhub-2", expectedVerticalKey: "public-speaking", expectedMenuCategory: "Public Speaking" },
  { slug: "security-services-2", expectedVerticalKey: "security-services", expectedMenuCategory: "Security Services" },
];

const ARBITRARY_MERCHANT_COMPANIES: {
  label: string;
  company: { name: string; slug: string; category: string; variant?: string | null };
  expectedVerticalKey: CanonicalVerticalKey;
  expectedMenuCategory: string;
}[] = [
  {
    label: "Arbitrary Barbershop under Booking & Appointments",
    company: { name: "Fade Masters Grooming Lounge", slug: "fade-masters-nairobi", category: "Booking & Appointments", variant: "Barbershop" },
    expectedVerticalKey: "barbershop",
    expectedMenuCategory: "Barbershop",
  },
  {
    label: "Arbitrary Drycleaning under Booking & Appointments",
    company: { name: "Sparkle Garment Care", slug: "sparkle-garment-care", category: "Booking & Appointments", variant: "Drycleaning" },
    expectedVerticalKey: "drycleaning",
    expectedMenuCategory: "Drycleaning",
  },
  {
    label: "Arbitrary Property Management under Real Estate",
    company: { name: "Metro Heights Estates", slug: "metro-heights-management", category: "Real Estate", variant: "Property Management" },
    expectedVerticalKey: "property-management",
    expectedMenuCategory: "Property Management",
  },
  {
    label: "Arbitrary Auto Parts Store under E-commerce",
    company: { name: "Apex Motor Spares Ltd", slug: "apex-motor-spares", category: "E-commerce", variant: "Automotive & Motor Accessories" },
    expectedVerticalKey: "automotive-store",
    expectedMenuCategory: "Automotive Store",
  },
  {
    label: "Arbitrary Car Dealership 2 under Automotive",
    company: { name: "Vanguard Auto Plaza", slug: "vanguard-auto-plaza", category: "Automotive", variant: "Car Dealership 2" },
    expectedVerticalKey: "automotive-2",
    expectedMenuCategory: "Car Dealership 2",
  },
  {
    label: "Arbitrary Keynote Speaker under Public Speaking",
    company: { name: "Dr. Amina Keynote Global", slug: "amina-keynotes", category: "Public Speaking", variant: "Standard Speaker Site" },
    expectedVerticalKey: "public-speaking",
    expectedMenuCategory: "Public Speaking",
  },
  {
    label: "Arbitrary Executive Coach under Consultant & Coach",
    company: { name: "C-Suite Leadership Partners", slug: "c-suite-advisory", category: "Consultant & Coach", variant: "Executive Coach (v1)" },
    expectedVerticalKey: "executive-coach",
    expectedMenuCategory: "Consultant & Coach",
  },
  {
    label: "Arbitrary General Corporate Portfolio (Non-Bullion)",
    company: { name: "Global Corp Holdings", slug: "global-corp-holdings", category: "Company Portfolio", variant: "Company Portfolio" },
    expectedVerticalKey: "company-portfolio",
    expectedMenuCategory: "Company Portfolio",
  },
  {
    label: "Arbitrary Online Courses Academy (Not K-12 Physical School)",
    company: { name: "Zenith Tech Online Academy", slug: "zenith-online-academy", category: "Educational & Online Courses", variant: "Courses Layout 2" },
    expectedVerticalKey: "online-courses",
    expectedMenuCategory: "Online Courses",
  },
  {
    label: "Explicit EducationModel: SCHOOL overrides Online Learning variant",
    company: { name: "Mount Moriah International School", slug: "educational-online-courses", category: "Educational & Online Courses", variant: "Online Learning", educationModel: "SCHOOL" } as any,
    expectedVerticalKey: "school-management",
    expectedMenuCategory: "School Management",
  },
  {
    label: "Explicit EducationModel: ONLINE_COURSES",
    company: { name: "SkillForge Digital", slug: "skillforge-digital", category: "Online Courses", variant: "Online Learning", educationModel: "ONLINE_COURSES" } as any,
    expectedVerticalKey: "online-courses",
    expectedMenuCategory: "Online Courses",
  },
  {
    label: "Explicit EducationModel: TRAINING_INSTITUTE",
    company: { name: "Nairobi Tech Bootcamp", slug: "nairobi-tech-bootcamp", category: "Training Institute", variant: "Training Programmes", educationModel: "TRAINING_INSTITUTE" } as any,
    expectedVerticalKey: "training-institute",
    expectedMenuCategory: "Training Institute",
  },
  {
    label: "Explicit EducationModel: HYBRID",
    company: { name: "Premier Hybrid Academy", slug: "premier-hybrid-academy", category: "Hybrid Education", variant: "Hybrid Academy", educationModel: "HYBRID" } as any,
    expectedVerticalKey: "hybrid-education",
    expectedMenuCategory: "Hybrid Education",
  },
  {
    label: "Regression Guard: Digital Goods Store (v2) NOT hijacked to Automotive-2",
    company: { name: "Pixel Digital Store", slug: "pixel-digital-store", category: "E-commerce", variant: "Digital Goods Store (v2)" },
    expectedVerticalKey: "ecommerce",
    expectedMenuCategory: "E-commerce",
  },
  {
    label: "Regression Guard: Wellness Retreat (v2) NOT hijacked to Automotive-2",
    company: { name: "Serenity Wellness", slug: "serenity-wellness", category: "Fitness & Wellness", variant: "Wellness Retreat (v2)" },
    expectedVerticalKey: "fitness-wellness",
    expectedMenuCategory: "Fitness & Wellness",
  },
  {
    label: "Specialty E-Commerce Variant: Shoes Store Menu Resolution",
    company: { name: "Nairobi Kicks", slug: "nairobi-kicks", category: "E-commerce", variant: "Shoes Store" },
    expectedVerticalKey: "ecommerce",
    expectedMenuCategory: "Shoes Store",
  },
];

async function runTestSuite() {
  console.log("=========================================================================");
  console.log("   SALESMANPRO MULTI-VERTICAL DASHBOARD & TAXONOMY RESOLVER TEST SUITE   ");
  console.log("=========================================================================\n");

  let totalPassed = 0;
  let totalFailed = 0;

  console.log("--- PART 1: 27 MASTER ASSIGNMENT VERTICALS (DB + TAXONOMY RESOLUTION) ---");
  for (const item of TARGET_VERTICALS) {
    const cleanIdentifier = item.slug.trim().toLowerCase().replace(/\s+/g, "-");
    const isAutoStoreIntent = cleanIdentifier === "automotive-store" || cleanIdentifier.startsWith("automotive-store.");
    const isAurumIntent = cleanIdentifier === "aurum-precious-metals-limitedl" || cleanIdentifier.startsWith("aurum-");

    process.stdout.write(`[Vertical ${String(item.index).padStart(2, "0")}/27] "${item.slug.padEnd(30)}" ... `);

    try {
      const company = await prisma.company.findFirst({
        where: {
          OR: [
            { slug: item.slug },
            { slug: cleanIdentifier },
            ...(isAutoStoreIntent ? [{ slug: "automotive-store" }] : []),
            ...(isAurumIntent ? [{ slug: "aurum-precious-metals-limitedl" }, { slug: "aurum-precious-metals-limited" }] : []),
          ],
        },
        include: { website: true },
      });

      if (!company) {
        throw new Error(`Company slug "${item.slug}" failed to resolve in database!`);
      }

      const resolved = resolveVerticalTaxonomy(company, item.slug, "ADMIN");

      if (resolved.verticalKey !== item.expectedVerticalKey) {
        throw new Error(
          `Expected verticalKey "${item.expectedVerticalKey}", got "${resolved.verticalKey}"`
        );
      }

      if (resolved.menuCategoryType !== item.expectedMenuCategory) {
        throw new Error(
          `Expected menuCategoryType "${item.expectedMenuCategory}", got "${resolved.menuCategoryType}"`
        );
      }

      console.log(
        `PASSED -> vertical: [${resolved.verticalKey}], menu: [${resolved.menuCategoryType}], tpl: [${resolved.templateId || "default"}]`
      );
      totalPassed++;
    } catch (err: any) {
      console.log(`FAILED! -> ${err.message}`);
      totalFailed++;
    }
  }

  console.log("\n--- PART 2: PRE-SEEDED DB COMPANIES WITH ARBITRARY SLUGS ---");
  for (const item of PRE_SEEDED_DB_COMPANIES) {
    process.stdout.write(`[Pre-Seeded DB] "${item.slug.padEnd(30)}" ... `);
    try {
      const company = await prisma.company.findFirst({
        where: { slug: item.slug },
        include: { website: true },
      });
      if (!company) {
        throw new Error(`Pre-seeded company "${item.slug}" not found in DB`);
      }
      const resolved = resolveVerticalTaxonomy(company, item.slug, "ADMIN");
      if (resolved.verticalKey !== item.expectedVerticalKey) {
        throw new Error(
          `Expected verticalKey "${item.expectedVerticalKey}", got "${resolved.verticalKey}"`
        );
      }
      if (resolved.menuCategoryType !== item.expectedMenuCategory) {
        throw new Error(
          `Expected menuCategoryType "${item.expectedMenuCategory}", got "${resolved.menuCategoryType}"`
        );
      }
      console.log(
        `PASSED -> name: "${company.name}", vertical: [${resolved.verticalKey}], menu: [${resolved.menuCategoryType}]`
      );
      totalPassed++;
    } catch (err: any) {
      console.log(`FAILED! -> ${err.message}`);
      totalFailed++;
    }
  }

  console.log("\n--- PART 3: ARBITRARY MERCHANT COMPANIES (SLUG-INDEPENDENT RESOLUTION) ---");
  for (const item of ARBITRARY_MERCHANT_COMPANIES) {
    process.stdout.write(`[Arbitrary Slug] ${item.label.padEnd(55)} ... `);
    try {
      const resolved = resolveVerticalTaxonomy(item.company, item.company.slug, "ADMIN");
      if (resolved.verticalKey !== item.expectedVerticalKey) {
        throw new Error(
          `Expected verticalKey "${item.expectedVerticalKey}", got "${resolved.verticalKey}"`
        );
      }
      if (resolved.menuCategoryType !== item.expectedMenuCategory) {
        throw new Error(
          `Expected menuCategoryType "${item.expectedMenuCategory}", got "${resolved.menuCategoryType}"`
        );
      }
      // Verify that general Company Portfolio does NOT turn on Bullion Desk mode
      if (item.company.slug === "global-corp-holdings" && resolved.isCommoditiesDesk) {
        throw new Error(`Expected isCommoditiesDesk=false for general Company Portfolio!`);
      }
      console.log(
        `PASSED -> vertical: [${resolved.verticalKey}], menu: [${resolved.menuCategoryType}]`
      );
      totalPassed++;
    } catch (err: any) {
      console.log(`FAILED! -> ${err.message}`);
      totalFailed++;
    }
  }

  const totalTests =
    TARGET_VERTICALS.length + PRE_SEEDED_DB_COMPANIES.length + ARBITRARY_MERCHANT_COMPANIES.length;
  console.log("\n-------------------------------------------------------------------------");
  console.log(`SUMMARY: ${totalPassed} Passed, ${totalFailed} Failed (Total: ${totalTests})`);
  console.log("-------------------------------------------------------------------------\n");

  if (totalFailed > 0) {
    process.exit(1);
  }
}

runTestSuite()
  .catch((err) => {
    console.error("Critical test runner crash:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
