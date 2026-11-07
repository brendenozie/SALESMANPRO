const fs = require('fs');
const path = require('path');

const rootDir = path.resolve('c:/Users/Brenden/Desktop/SalesForce/SalesMan');

const filesToPatch = [
  'app/api/admin/dashboard/booking/[slug]/route.ts',
  'app/api/admin/dashboard/events/[slug]/route.ts',
  'app/api/admin/dashboard/healthcare/[slug]/route.ts',
  'app/api/admin/dashboard/serviceprovider/[slug]/route.ts',
];

const replacementCode = `      const isObjectId = /^[0-9a-fA-F]{24}$/.test(companyId);
      const company = await prisma.company.findFirst({
        where: {
          OR: [
            ...(isObjectId ? [{ id: companyId }] : []),
            { slug: companyId },
          ],
        },
        select: { id: true },
      });

      if (!company) {
        return formatResponse(false, { message: "Company not found" });
      }

      const resolvedCompanyId = company.id;`;

filesToPatch.forEach(rel => {
  const fullPath = path.join(rootDir, rel);
  if (!fs.existsSync(fullPath)) return;
  let content = fs.readFileSync(fullPath, 'utf-8');

  // Replace findUnique pattern
  const targetPattern = /const company = await prisma\.company\.findUnique\(\{[\s\S]*?\}\);[\s\S]*?if \(!company\) \{[\s\S]*?return formatResponse\(false, \{ message: "Company not found" \}\);[\s\S]*?\}(?:\s*\/\/\s*const companyId = company\.id;)?/;

  if (targetPattern.test(content)) {
    content = content.replace(targetPattern, replacementCode);
    // Also replace subsequent occurrences of where: { companyId } with resolvedCompanyId or set companyId = resolvedCompanyId
    content = content.replace(/const resolvedCompanyId = company\.id;/, 'const resolvedCompanyId = company.id;\n      const companyId = resolvedCompanyId;');
    fs.writeFileSync(fullPath, content, 'utf-8');
    console.log(`[PATCHED] ${rel}`);
  } else {
    console.log(`[PATTERN MISMATCH] ${rel}`);
  }
});
