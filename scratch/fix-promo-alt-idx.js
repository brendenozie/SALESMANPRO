const fs = require('fs');
const path = require('path');

const LAYOUTS_DIR = path.join(process.cwd(), 'components', 'site', 'layouts');

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (e.name.endsWith('.tsx')) acc.push(full);
  }
  return acc;
}

const files = walk(LAYOUTS_DIR);
let fixedAltCount = 0;
let fixedIdxCount = 0;

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  const orig = content;

  // 1. Fix alt=<EditableElement ...>{expr}</EditableElement> (with optional trailing comment)
  // Replace with alt={expr || 'Promotion'}
  content = content.replace(
    /alt=<EditableElement\b[^>]*>\{([^}]+)\}<\/EditableElement>/g,
    (_, innerExpr) => `alt={${innerExpr.trim()} || 'Promotion'}`
  );

  if (content !== orig) fixedAltCount++;

  // 2. Fix undefined `idx` in `if (promotions.length === 1) { const promo = promotions[0];`
  if (
    content.includes('if (promotions.length === 1)') &&
    content.includes('${idx}') &&
    !/const\s+idx\s*=/.test(content.split('if (promotions.length === 1)')[1].slice(0, 200))
  ) {
    content = content.replace(
      /(if\s*\(\s*promotions\.length\s*===\s*1\s*\)\s*\{\s*\r?\n\s*const\s+promo\s*=\s*promotions\[0\];)/,
      `$1\n    const idx = 0;`
    );
    fixedIdxCount++;
  }

  if (content !== orig) {
    fs.writeFileSync(file, content, 'utf8');
    console.log('FIXED:', path.relative(process.cwd(), file));
  }
}

console.log(`\nFixed alt=<EditableElement> in ${fixedAltCount} files, missing idx in ${fixedIdxCount} files.`);
