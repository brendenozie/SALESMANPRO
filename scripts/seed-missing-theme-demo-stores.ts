/**
 * scripts/seed-missing-theme-demo-stores.ts
 *
 * Safe, idempotent staging seed utility for DEF-014:
 * Ensures the 4 canonical templates without an active local demo store
 * (salon-bookings@v1, school@v1, ecommerce-accessories@v1, company-portfolio@v1)
 * have active staging demo storefronts for full 56-theme live Playwright certification.
 *
 * SAFETY GUARD:
 * - Refuses to run if NODE_ENV === "production" unless ALLOW_STAGING_SEED=true.
 * - Never overwrites existing customer companies or websites; strictly uses upsert-if-missing.
 */

import prisma from "@/server/db/prismadb";

interface DemoStoreSpec {
  slug: string;
  name: string;
  category: string;
  variant: string;
  templateKey: string;
  description: string;
  educationModel?: "SCHOOL";
}

const MISSING_DEMO_STORES: DemoStoreSpec[] = [
  {
    slug: "salon-spa-demo",
    name: "Lumiere Salon & Spa",
    category: "Bookings",
    variant: "Salon Bookings",
    templateKey: "salon-bookings@v1",
    description: "Luxury hair, nail, and wellness salon with online appointment scheduling.",
  },
  {
    slug: "school-portal-demo",
    name: "Greenfield Academy Portal",
    category: "School Management",
    variant: "School Portal",
    templateKey: "school@v1",
    description: "K-12 institutional school portal for admissions, academics, and parent engagement.",
    educationModel: "SCHOOL",
  },
  {
    slug: "automotive-store-demo",
    name: "Apex Auto Parts & Accessories",
    category: "E-commerce",
    variant: "Automotive Store",
    templateKey: "ecommerce-accessories@v1",
    description: "Genuine vehicle spare parts, performance accessories, and lubricants.",
  },
  {
    slug: "company-portfolio-dark-demo",
    name: "Vanguard Enterprise Holdings",
    category: "Corporate",
    variant: "Company Portfolio",
    templateKey: "company-portfolio@v1",
    description: "Institutional corporate portfolio showcasing enterprise infrastructure and governance.",
  },
  {
    slug: "saas-platform-demo",
    name: "CloudPulse SaaS Platform",
    category: "SaaS & Web Apps",
    variant: "Default",
    templateKey: "saas@v1",
    description: "Cloud software platform with subscription plans, analytics, and enterprise onboarding.",
  },
];

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_STAGING_SEED !== "true") {
    throw new Error("Refusing to seed demo stores in production without ALLOW_STAGING_SEED=true");
  }

  const owner = await prisma.user.findFirst({
    where: { role: { in: ["SUPER_ADMIN", "ADMIN"] } },
    select: { id: true, email: true },
  });
  if (!owner) {
    throw new Error("No ADMIN or SUPER_ADMIN user found to own staging demo stores.");
  }

  const defaultPlan = await (prisma as any).plan.findFirst({
    orderBy: { price: "asc" },
    select: { id: true, name: true },
  });

  const renewalDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  for (const spec of MISSING_DEMO_STORES) {
    const existing = await prisma.company.findUnique({
      where: { slug: spec.slug },
      select: { id: true, slug: true },
    });

    if (existing) {
      console.log(`[SKIP] Staging store already exists: /site/${spec.slug}`);
      continue;
    }

    const company = await prisma.company.create({
      data: {
        name: spec.name,
        slug: spec.slug,
        category: spec.category,
        variant: spec.variant,
        description: spec.description,
        hasWebsite: true,
        currency: "KES",
        contactEmail: `demo+${spec.slug}@salesmanpro.store`,
        contactPhone: "+254700000000",
        userId: owner.id,
        ...(spec.educationModel ? { educationModel: spec.educationModel } : {}),
        website: {
          create: {
            name: spec.name,
            templateKey: spec.templateKey,
            status: "PUBLISHED",
            theme: {},
            navigation: {},
          },
        },
        ...(defaultPlan
          ? {
              subscriptionCompanies: {
                create: {
                  plan: { connect: { id: defaultPlan.id } },
                  user: { connect: { id: owner.id } },
                  status: "ACTIVE",
                  renewalDate,
                  billingCycle: "ANNUAL",
                },
              },
            }
          : {}),
      },
    });

    console.log(`[CREATED] Staging store: /site/${company.slug} (${spec.templateKey})`);
  }

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
