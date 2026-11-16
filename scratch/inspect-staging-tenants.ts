import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
async function main() {
  const names = [
    "Mount Moriah International School2",
    "Mount Moriah International School3",
    "1Cheptulu School",
    "Checptulu School2",
    "cheptulu school3",
  ];
  const companies = await prisma.company.findMany({
    where: { name: { in: names } },
    select: {
      id: true,
      name: true,
      slug: true,
      category: true,
      variant: true,
      educationModel: true,
      createdAt: true,
      user: { select: { id: true, email: true, name: true, role: true } },
      website: { select: { id: true, templateKey: true, status: true, publishedAt: true } },
    },
  });
  console.log("STAGING_TENANTS:", JSON.stringify(companies, null, 2));
  const cats = await prisma.companyCategory.findMany({
    where: {
      OR: [
        { name: { contains: "educat", mode: "insensitive" } },
        { name: { contains: "school", mode: "insensitive" } },
        { name: { contains: "course", mode: "insensitive" } },
        { name: { contains: "training", mode: "insensitive" } },
      ],
    },
    include: { variants: true },
  });
  console.log("EXISTING_EDU_CATEGORIES:", JSON.stringify(cats, null, 2));
}
main().finally(() => prisma.$disconnect());
