const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const companies = await prisma.company.findMany();
  console.log('Total companies in DB:', companies.length);

  const keywords = ['aurum', 'precious', 'metal', 'gold', 'barber', 'clean', 'dry', 'property', 'logistic', 'coach', 'speak', 'auto', 'store', 'vehicle'];

  const found = companies.filter(c => {
    const text = [c.name, c.slug, c.category, c.variant, c.description].filter(Boolean).join(' ').toLowerCase();
    return keywords.some(k => text.includes(k));
  });

  console.log(`Found ${found.length} matches in memory:`);
  found.forEach(c => {
    console.log(`id: ${c.id} | slug: "${c.slug}" | name: "${c.name}" | category: "${c.category}" | variant: "${c.variant}"`);
  });
}

main().catch(console.error).finally(() => prisma.$disconnect());
