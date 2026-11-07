const fs = require('fs');
const path = require('path');

const rootDir = path.resolve('c:/Users/Brenden/Desktop/SalesForce/SalesMan');
const dashboardApiDir = path.join(rootDir, 'app/api/admin/dashboard');

function scanDir(dir) {
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const full = path.join(dir, item);
    if (fs.statSync(full).isDirectory()) {
      scanDir(full);
    } else if (item === 'route.ts') {
      const content = fs.readFileSync(full, 'utf-8');
      const rel = path.relative(rootDir, full);
      
      const hasFindUniqueId = /where:\s*\{\s*id:\s*(?:companyId|params\??\.slug|slug)/.test(content);
      const checksObjectId = /ObjectId|isValidObjectId|findCompanyCached|findFirst/.test(content);
      
      console.log(`[${rel}]`);
      if (hasFindUniqueId && !checksObjectId) {
        console.log(`  CRITICAL: Direct findUnique({ where: { id } }) without slug fallback or ObjectId validation!`);
      } else {
        console.log(`  OK/Handled: findUnique=${hasFindUniqueId}, checks=${checksObjectId}`);
      }
    }
  }
}

scanDir(dashboardApiDir);
