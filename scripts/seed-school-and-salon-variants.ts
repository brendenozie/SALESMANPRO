/**
 * scripts/seed-school-and-salon-variants.ts
 *
 * Production-safe, idempotent seed script for:
 *  1. School Portal (school@v1 / SchoolLayout) under "School Management"
 *     and "Educational & Online Courses"
 *  2. Salon & Spa (salon-bookings@v1 / SalonBookingsLayout) as both a standalone
 *     "Salon & Spa" CompanyCategory and a variant under "Booking & Appointments"
 *
 * Never deletes records, never modifies Ghuba records, and never overwrites
 * customer stores. Safe to run repeatedly on local, staging, and production DBs:
 *
 *   Local:      npx ts-node --transpile-only --project tsconfig.worker.json scripts/seed-school-and-salon-variants.ts
 *   Production: DATABASE_URL="<prod-uri>" npx ts-node --transpile-only --project tsconfig.worker.json scripts/seed-school-and-salon-variants.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface VariantSeed {
  name: string;
  link: string;
  description: string;
  tag: string;
}

async function ensureCategory(name: string, icon: string, status = "active") {
  const existing = await prisma.companyCategory.findFirst({
    where: { name },
    include: { variants: true },
  });
  if (existing) {
    console.log(`[OK] CompanyCategory "${name}" exists (${existing.id})`);
    return existing;
  }
  const created = await prisma.companyCategory.create({
    data: { name, icon, status },
    include: { variants: true },
  });
  console.log(`[CREATED] CompanyCategory "${name}" (${created.id})`);
  return created;
}

async function ensureVariant(categoryId: string, categoryName: string, variant: VariantSeed) {
  const existing = await prisma.variant.findFirst({
    where: { categoryId, name: variant.name },
  });
  if (existing) {
    console.log(
      `[SKIP] Variant "${variant.name}" already exists under "${categoryName}" (${existing.id})`
    );
    return existing;
  }
  const created = await prisma.variant.create({
    data: {
      name: variant.name,
      link: variant.link,
      description: variant.description,
      tag: variant.tag,
      categoryId,
    },
  });
  console.log(
    `[CREATED] Variant "${variant.name}" under "${categoryName}" (${created.id})`
  );
  return created;
}

async function main() {
  const schoolVariant: VariantSeed = {
    name: "School Portal",
    link: "https://educational-online-courses.salesmanpro.site",
    description:
      "Institutional K-12 school storefront with admissions, academic departments, campus notices, and Parent/Student/Teacher portal access.",
    tag: "New",
  };

  const salonVariant: VariantSeed = {
    name: "Salon & Spa",
    link: "https://salon-spa-demo.salesmanpro.site",
    description:
      "Luxury beauty salon, hair studio, and spa booking storefront with treatment menus, stylist schedules, and online appointments.",
    tag: "New",
  };

  // 1. School Management + Educational & Online Courses -> School Portal variant
  const schoolMgmt = await ensureCategory("School Management", "🏫");
  await ensureVariant(schoolMgmt.id, schoolMgmt.name, schoolVariant);

  const eduLegacy = await prisma.companyCategory.findFirst({
    where: { name: "Educational & Online Courses" },
  });
  if (eduLegacy) {
    await ensureVariant(eduLegacy.id, eduLegacy.name, schoolVariant);
  } else {
    console.log(
      `[INFO] Legacy category "Educational & Online Courses" not found; skipped cross-link.`
    );
  }

  // 2. Salon & Spa standalone category + Booking & Appointments variant
  const salonCategory = await ensureCategory("Salon & Spa", "💆‍♀️");
  await ensureVariant(salonCategory.id, salonCategory.name, salonVariant);

  const bookingCategory = await prisma.companyCategory.findFirst({
    where: { name: "Booking & Appointments" },
  });
  if (bookingCategory) {
    await ensureVariant(bookingCategory.id, bookingCategory.name, salonVariant);
  } else {
    console.log(
      `[INFO] Parent category "Booking & Appointments" not found; skipped cross-link.`
    );
  }

  // 3. Align the two official demo stores (if present in this DB)
  const schoolDemo = await prisma.company.findFirst({
    where: { slug: "educational-online-courses" },
    select: { id: true, name: true, variant: true, educationModel: true },
  });
  if (schoolDemo && schoolDemo.variant !== "School Portal") {
    await prisma.company.update({
      where: { id: schoolDemo.id },
      data: {
        variant: "School Portal",
        educationModel: schoolDemo.educationModel || "SCHOOL",
      },
    });
    console.log(
      `[UPDATED] Demo store "educational-online-courses" variant -> "School Portal"`
    );
  }

  const salonDemo = await prisma.company.findFirst({
    where: { slug: "salon-spa-demo" },
    select: { id: true, name: true, category: true, variant: true },
  });
  if (
    salonDemo &&
    (salonDemo.category !== "Salon & Spa" || salonDemo.variant !== "Salon & Spa")
  ) {
    await prisma.company.update({
      where: { id: salonDemo.id },
      data: {
        category: "Salon & Spa",
        variant: "Salon & Spa",
      },
    });
    console.log(
      `[UPDATED] Demo store "salon-spa-demo" category & variant -> "Salon & Spa"`
    );
  }

  console.log("\nDone! School Portal and Salon & Spa variants are synchronized.");
}

main()
  .catch((err) => {
    console.error("Failed to seed School & Salon variants:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
