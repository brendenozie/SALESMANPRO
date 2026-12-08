const fs = require('fs');
const path = require('path');

const LAYOUTS_DIR = path.join(process.cwd(), 'components', 'site', 'layouts');

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (e.name === 'index.tsx' && /(PromoSection|SecondPromoSection|PromotionsSection|PromotionSection)\\index\.tsx$/i.test(full)) {
      acc.push(full);
    }
  }
  return acc;
}

const files = walk(LAYOUTS_DIR);
let updatedCount = 0;

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (!content.includes('ctaLink')) continue;
  if (content.includes('useThemeDestination') || content.includes('buildUrl')) continue;

  const orig = content;

  // 1. Add import if missing
  if (!content.includes("useThemeDestination")) {
    content = content.replace(
      /(import\s+[^\n]*useStoreContext[^\n]*\n)/,
      `$1import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';\n`
    );
    if (content === orig) {
      content = content.replace(
        /(import\s+React[^\n]*\n)/,
        `$1import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';\n`
      );
    }
  }

  // 2. Add const resolveDestination = useThemeDestination(); inside the component
  content = content.replace(
    /(export\s+default\s+function\s+\w+\s*\([^)]*\)\s*\{[^\n]*\n)/,
    `$1  const resolveDestination = useThemeDestination();\n`
  );

  // 3. Replace href={promo|item|promotion.ctaLink ...}
  content = content.replace(
    /href=\{(promo|item|promotion)\.ctaLink\s*\|\|\s*(['"`][^'"`]*['"`])\}/g,
    (_, varName, fallback) => `href={resolveDestination((${varName} as any).destination, ${varName}.ctaLink || ${fallback})}`
  );
  content = content.replace(
    /href=\{(promo|item|promotion)\.ctaLink\}/g,
    (_, varName) => `href={resolveDestination((${varName} as any).destination, ${varName}.ctaLink)}`
  );

  if (content !== orig && content.includes('resolveDestination(')) {
    fs.writeFileSync(file, content, 'utf8');
    updatedCount++;
    console.log('UPDATED:', path.relative(process.cwd(), file));
  } else {
    console.log('SKIPPED (manual check needed):', path.relative(process.cwd(), file));
  }
}

console.log(`\nTotal updated: ${updatedCount}`);
