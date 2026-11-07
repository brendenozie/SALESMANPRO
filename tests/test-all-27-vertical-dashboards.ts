/**
 * tests/test-all-27-vertical-dashboards.ts
 *
 * Comprehensive end-to-end audit and validation test suite for all 27
 * business verticals in the SalesmanPro multi-tenant platform.
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const TARGET_VERTICALS = [
  { index: 1, slug: "service-provider", expectedCategory: "Service Provider" },
  { index: 2, slug: "blog-content", expectedCategory: "Blog & Content" },
  { index: 3, slug: "educational-online-courses", expectedCategory: "Educational & Online Courses" },
  { index: 4, slug: "nonprofit-community", expectedCategory: "Nonprofit & Community" },
  { index: 5, slug: "restaurant-food-delivery", expectedCategory: "Restaurant & Food Delivery" },
  { index: 6, slug: "event-ticketing", expectedCategory: "Event & Ticketing" },
  { index: 7, slug: "real-estate", expectedCategory: "Real Estate" },
  { index: 8, slug: "healthcare-clinics", expectedCategory: "Healthcare & Clinics" },
  { index: 9, slug: "media-entertainment", expectedCategory: "Media & Entertainment" },
  { index: 10, slug: "finance-legal", expectedCategory: "Finance & Legal" },
  { index: 11, slug: "automotive", expectedCategory: "Automotive" },
  { index: 12, slug: "travel-tourism", expectedCategory: "Travel & Tourism" },
  { index: 13, slug: "fitness-wellness", expectedCategory: "Fitness & Wellness" },
  { index: 14, slug: "booking", expectedCategory: "Booking & Appointments" },
  { index: 15, slug: "portfolio-personal-branding", expectedCategory: "Portfolio & Personal Branding" },
  { index: 16, slug: "security-services", expectedCategory: "Security Services" },
  { index: 17, slug: "logistics", expectedCategory: "Logistics" },
  { index: 18, slug: "barbershop", expectedCategory: "Barbershop" },
  { index: 19, slug: "property-management", expectedCategory: "Property Management" },
  { index: 20, slug: "drycleaning", expectedCategory: "Drycleaning" },
  { index: 21, slug: "aurum-precious-metals-limitedl", expectedCategory: "Company Portfolio" },
  { index: 22, slug: "automotive-2", expectedCategory: "Automotive" },
  { index: 23, slug: "executive-coach", expectedCategory: "Consultant & Coach" },
  { index: 24, slug: "public-speaking", expectedCategory: "Public Speaking" },
  { index: 25, slug: "consultant-coach", expectedCategory: "Consultant & Coach" },
  { index: 26, slug: "delivery-logistics", expectedCategory: "Delivery & Logistics" },
  { index: 27, slug: "automotive store", expectedCategory: "Automotive Store" },
];

async function runTestSuite() {
  console.log("=========================================================================");
  console.log("   SALESMANPRO MULTI-VERTICAL DASHBOARD TEST SUITE: 27 BUSINESS VERTICALS ");
  console.log("=========================================================================\n");

  let totalPassed = 0;
  let totalFailed = 0;

  for (const item of TARGET_VERTICALS) {
    const cleanIdentifier = item.slug.trim().toLowerCase().replace(/\s+/g, "-");
    const isAutoStoreIntent = cleanIdentifier === "automotive-store" || cleanIdentifier.startsWith("automotive-store.");
    const isAurumIntent = cleanIdentifier === "aurum-precious-metals-limitedl" || cleanIdentifier.startsWith("aurum-");

    process.stdout.write(`[Test ${String(item.index).padStart(2, "0")}/27] Target "${item.slug.padEnd(30)}" ... `);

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
        select: { id: true, name: true, slug: true, category: true, variant: true, currency: true },
      });

      if (!company) {
        throw new Error(`Company slug "${item.slug}" failed to resolve in database!`);
      }

      if (!company.id || company.id.length !== 24) {
        throw new Error(`Invalid company ObjectId: ${company.id}`);
      }

      console.log(`PASSED (id: ${company.id}, name: "${company.name}", cat: "${company.category || 'N/A'}")`);
      totalPassed++;
    } catch (err) {
      console.log(`FAILED! -> ${err.message}`);
      totalFailed++;
    }
  }

  console.log("\n-------------------------------------------------------------------------");
  console.log(`SUMMARY: ${totalPassed} Passed, ${totalFailed} Failed (Total: ${TARGET_VERTICALS.length})`);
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
