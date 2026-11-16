/**
 * scripts/seed-education-categories.ts
 *
 * Non-destructively seeds the separated education CompanyCategory records:
 * - School Management
 * - Online Courses
 * - Training Institute
 * - Hybrid Education
 *
 * Preserves "Educational & Online Courses" and its variants intact.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const EDUCATION_CATEGORIES = [
  {
    name: "School Management",
    icon: "🏫",
    status: "active",
    variants: [
      {
        name: "School Portal",
        link: "https://educational-online-courses.salesmanpro.site",
        description: "Complete K-12 school administration, CBC, fees, attendance, and parent portal.",
        tag: "Standard",
      },
    ],
  },
  {
    name: "Online Courses",
    icon: "🎓",
    status: "active",
    variants: [
      {
        name: "Online Learning",
        link: "https://educational-online-courses.salesmanpro.site",
        description: "Self-paced online courses, video lessons, learner progress, and certificates.",
        tag: "Standard",
      },
      {
        name: "Courses Layout 2",
        link: "https://courses-layout-2.salesmanpro.site",
        description: "Alternate storefront layout for digital academies and course creators.",
        tag: "Standard",
      },
      {
        name: "Courses Layout 3",
        link: "https://courses-layout-3.salesmanpro.site",
        description: "Modern course catalog layout with curriculum preview.",
        tag: "Standard",
      },
    ],
  },
  {
    name: "Training Institute",
    icon: "🧑‍🏫",
    status: "active",
    variants: [
      {
        name: "Corporate & Vocational Training",
        link: "https://courses-layout-2.salesmanpro.site",
        description: "Bootcamps, cohorts, workshops, and professional certifications.",
        tag: "Standard",
      },
    ],
  },
  {
    name: "Hybrid Education",
    icon: "🏛️",
    status: "active",
    variants: [
      {
        name: "Hybrid Campus & Digital Academy",
        link: "https://educational-online-courses.salesmanpro.site",
        description: "Combined K-12 campus administration and online course delivery.",
        tag: "Standard",
      },
    ],
  },
];

async function main() {
  for (const cat of EDUCATION_CATEGORIES) {
    const existing = await prisma.companyCategory.findFirst({
      where: { name: cat.name },
      include: { variants: true },
    });

    if (existing) {
      console.log(`[SKIP] CompanyCategory "${cat.name}" already exists (${existing.id}).`);
      continue;
    }

    const created = await prisma.companyCategory.create({
      data: {
        name: cat.name,
        icon: cat.icon,
        status: cat.status,
        variants: {
          create: cat.variants,
        },
      },
      include: { variants: true },
    });
    console.log(`[CREATED] CompanyCategory "${created.name}" (${created.id}) with ${created.variants.length} variant(s).`);
  }
}

main()
  .catch((err) => {
    console.error("Failed to seed education categories:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
