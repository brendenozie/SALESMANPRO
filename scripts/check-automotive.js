const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const companies = await prisma.company.findMany({
    where: {
      slug: { in: ['automotive', 'automotive-2', 'automotive-store', 'automotive store'] }
    },
    select: { id: true, name: true, slug: true, category: true, variant: true }
  });
  console.log(JSON.stringify(companies, null, 2));
}
main().finally(() => prisma.$disconnect());
