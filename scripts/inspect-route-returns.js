const fs = require('fs');
const path = require('path');

const rootDir = path.resolve('c:/Users/Brenden/Desktop/SalesForce/SalesMan');

const routes = [
  'serviceprovider',
  'logistics',
  'fitness',
  'travel',
  'events',
  'booking',
  'real-estate',
  'automotive',
  'healthcare',
  'media',
  'nonprofit',
  'portfolio',
  'restaurent',
  'finance-legal',
  'blog',
  'coach',
  'saas'
];

routes.forEach(r => {
  const p = path.join(rootDir, 'app/api/admin/dashboard', r, '[slug]/route.ts');
  if (!fs.existsSync(p)) {
    console.log(`[NOT FOUND] ${r}`);
    return;
  }
  const content = fs.readFileSync(p, 'utf-8');
  const m = content.match(/const\s+responseData\s*=\s*\{([\s\S]*?)\n\s*\};/);
  if (m) {
    const keys = m[1].split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('//') && l.includes(':'))
      .map(l => l.split(':')[0].trim());
    console.log(`[${r}] keys (${keys.length}): ${keys.join(', ')}`);
  } else {
    // Check what is returned
    const formatMatch = content.match(/formatResponse\(true,\s*([A-Za-z0-9_]+)/);
    console.log(`[${r}] returns: ${formatMatch ? formatMatch[1] : 'unknown'}`);
  }
});
