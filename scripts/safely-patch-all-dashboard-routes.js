const fs = require('fs');
const path = require('path');

const rootDir = path.resolve('c:/Users/Brenden/Desktop/SalesForce/SalesMan');
const dashboardApiDir = path.join(rootDir, 'app/api/admin/dashboard');

function findRouteFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      findRouteFiles(filePath, fileList);
    } else if (file === 'route.ts' && filePath.includes('[slug]')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const routeFiles = findRouteFiles(dashboardApiDir);
console.log(`Found ${routeFiles.length} slug-based route files.`);

routeFiles.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  const rel = path.relative(rootDir, file);

  // If already handles company resolution by slug, skip
  if (content.includes('isObjectId') && content.includes('resolvedCompanyId')) {
    console.log(`[ALREADY RESOLVED] ${rel}`);
    return;
  }

  // Look for: const companyId = params?.slug as string;
  const match = content.match(/const\s+(?:companyId|slug)\s*=\s*params\??\.slug\s*as\s*string;/);
  if (!match) {
    console.log(`[NO MATCH] ${rel}`);
    return;
  }

  const resolutionBlock = `const rawCompanyIdentifier = params?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier);
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const companyId = companyRecord.id;
    const resolvedCompanyId = companyRecord.id;`;

  // Replace
  content = content.replace(match[0], resolutionBlock);
  fs.writeFileSync(file, content, 'utf-8');
  console.log(`[SAFELY PATCHED] ${rel}`);
});
