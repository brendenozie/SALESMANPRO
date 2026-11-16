import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
async function main() {
  const slugs = [
    "barbershop",
    "aurum-precious-metals-limitedl",
    "consultant-coach",
    "delivery-logistics",
    "flourishhub",
    "flourishhub-3",
    "pflourishhub",
    "flourishhub-2",
  ];
  const rows = await prisma.company.findMany({
    where: {
      OR: [
        { slug: { in: slugs } },
        { name: { contains: "Wellness Retreat", mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, slug: true, category: true, variant: true },
  });
  console.log("PREEXISTING_9_CHECK:", JSON.stringify(rows, null, 2));
}
main().finally(() => prisma.$disconnect());
