/**
 * scripts/pack-standalone.js
 *
 * Assembles the production-ready standalone deployment bundle.
 * Next.js output: 'standalone' produces .next/standalone with a minimal server.js
 * and traced node_modules. This script copies required static assets, workers,
 * ecosystem configuration, and public files into the standalone directory.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const STANDALONE_DIR = path.join(ROOT_DIR, '.next', 'standalone');

function copyDirRecursive(src, dest, excludeDirs = new Set()) {
  if (!fs.existsSync(src)) {
    console.warn(`[pack-standalone] Warning: Source directory does not exist: ${src}`);
    return;
  }
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory() && excludeDirs.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function copyFile(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`[pack-standalone] Warning: Source file does not exist: ${src}`);
    return;
  }
  const parent = path.dirname(dest);
  fs.mkdirSync(parent, { recursive: true });
  fs.copyFileSync(src, dest);
}

console.log('📦 Assembling standalone deployment bundle...');

if (!fs.existsSync(STANDALONE_DIR)) {
  console.error(`❌ Error: Standalone output directory not found at ${STANDALONE_DIR}`);
  console.error('Make sure Next.js build completed with output: "standalone".');
  process.exit(1);
}

// Helper to recursively locate a specific file within a directory tree
function findFileRecursive(dir, targetFile, maxDepth = 8, currentDepth = 0) {
  if (currentDepth > maxDepth || !fs.existsSync(dir)) return null;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (!entry.isDirectory() && entry.name === targetFile) {
        return fullPath;
      }
      if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.next') {
        const found = findFileRecursive(fullPath, targetFile, maxDepth, currentDepth + 1);
        if (found) return found;
      }
    }
  } catch (e) { }
  return null;
}

// 1. Promote nested standalone output to root if Next.js created a subdirectory
if (!fs.existsSync(path.join(STANDALONE_DIR, 'server.js'))) {
  const foundServerJs = findFileRecursive(STANDALONE_DIR, 'server.js');
  if (foundServerJs) {
    const nestedDir = path.dirname(foundServerJs);
    console.log(`-> Found nested standalone server.js at ${nestedDir}, promoting to root...`);
    copyDirRecursive(nestedDir, STANDALONE_DIR);
  }
}

if (!fs.existsSync(path.join(STANDALONE_DIR, 'server.js'))) {
  console.error(`❌ Error: server.js not found in standalone output at ${STANDALONE_DIR}`);
  console.error('Make sure Next.js build completed with output: "standalone".');
  process.exit(1);
}


// 2. Copy Next.js static assets (.next/static -> .next/standalone/.next/static)
console.log('-> Copying .next/static...');
copyDirRecursive(
  path.join(ROOT_DIR, '.next', 'static'),
  path.join(STANDALONE_DIR, '.next', 'static')
);

// 3. Copy public directory (public -> .next/standalone/public), excluding shared large assets
console.log('-> Copying public directory (excluding download-desktop & uploads)...');
copyDirRecursive(
  path.join(ROOT_DIR, 'public'),
  path.join(STANDALONE_DIR, 'public'),
  new Set(['download-desktop', 'uploads'])
);

// 3b. Copy pdf.worker.mjs to server chunks if present
const pdfWorkerSrc = path.join(ROOT_DIR, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs');
const standaloneServerChunks = path.join(STANDALONE_DIR, '.next', 'server', 'chunks');
if (fs.existsSync(pdfWorkerSrc) && fs.existsSync(standaloneServerChunks)) {
  console.log('-> Copying pdf.worker.mjs to server chunks...');
  copyFile(pdfWorkerSrc, path.join(standaloneServerChunks, 'pdf.worker.mjs'));
}

// 4. Copy compiled background workers (dist-worker -> .next/standalone/dist-worker)
if (fs.existsSync(path.join(ROOT_DIR, 'dist-worker'))) {
  console.log('-> Copying dist-worker...');
  copyDirRecursive(
    path.join(ROOT_DIR, 'dist-worker'),
    path.join(STANDALONE_DIR, 'dist-worker')
  );
  const aliasSrc = path.join(ROOT_DIR, 'workers', 'resolve-alias.js');
  if (fs.existsSync(aliasSrc)) {
    copyFile(aliasSrc, path.join(STANDALONE_DIR, 'dist-worker', 'workers', 'resolve-alias.js'));
    copyFile(aliasSrc, path.join(STANDALONE_DIR, 'dist-worker', 'resolve-alias.js'));
    copyFile(aliasSrc, path.join(STANDALONE_DIR, 'workers', 'resolve-alias.js'));
  }

  // 4b. Copy worker-only runtime packages (and their transitive dependencies) that Next.js standalone
  //     file tracing may omit because they are imported by dist-worker rather than app routes.
  const WORKER_REQUIRED_PACKAGES = ['web-push'];
  const rootNodeModules = path.join(ROOT_DIR, 'node_modules');
  const standaloneNodeModules = path.join(STANDALONE_DIR, 'node_modules');
  const copiedPackages = new Set();

  function copyPackageWithDeps(pkgName) {
    if (!pkgName || copiedPackages.has(pkgName)) return;
    copiedPackages.add(pkgName);

    const srcPkgDir = path.join(rootNodeModules, pkgName);
    const destPkgDir = path.join(standaloneNodeModules, pkgName);
    if (!fs.existsSync(srcPkgDir)) {
      console.warn(`[pack-standalone] Warning: Worker dependency "${pkgName}" not found in root node_modules.`);
      return;
    }
    if (!fs.existsSync(destPkgDir)) {
      copyDirRecursive(srcPkgDir, destPkgDir);
      console.log(`-> Bundled worker dependency: ${pkgName}`);
    }

    const pkgJsonPath = path.join(srcPkgDir, 'package.json');
    if (fs.existsSync(pkgJsonPath)) {
      try {
        const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
        const deps = Object.keys(pkgJson.dependencies || {});
        for (const dep of deps) {
          copyPackageWithDeps(dep);
        }
      } catch (err) {
        console.warn(`[pack-standalone] Warning reading package.json for ${pkgName}:`, err.message);
      }
    }
  }

  for (const pkg of WORKER_REQUIRED_PACKAGES) {
    copyPackageWithDeps(pkg);
  }
}

// 5. Copy PM2 ecosystem configuration
console.log('-> Copying ecosystem.config.js...');
copyFile(
  path.join(ROOT_DIR, 'ecosystem.config.js'),
  path.join(STANDALONE_DIR, 'ecosystem.config.js')
);

// 6. Copy Prisma schema
if (fs.existsSync(path.join(ROOT_DIR, 'prisma', 'schema.prisma'))) {
  console.log('-> Copying prisma/schema.prisma...');
  copyFile(
    path.join(ROOT_DIR, 'prisma', 'schema.prisma'),
    path.join(STANDALONE_DIR, 'prisma', 'schema.prisma')
  );
}

// 7. Inject auto-loading of .env at the top of server.js
const serverJsPath = path.join(STANDALONE_DIR, 'server.js');
if (fs.existsSync(serverJsPath)) {
  console.log('-> Injecting .env auto-loader into standalone server.js...');
  const serverContent = fs.readFileSync(serverJsPath, 'utf8');
  const envLoader = `// [Standalone Bootstrap] Auto-load environment variables from .env
(function() {
  const fs = require('fs');
  const path = require('path');
  const candidates = [
    path.join(__dirname, '.env'),
    '/var/www/salesmanpro/shared/.env',
    '/var/www/salesmanpro/.env'
  ];
  for (const envFile of candidates) {
    if (fs.existsSync(envFile)) {
      try {
        const lines = fs.readFileSync(envFile, 'utf8').split('\\n');
        for (const line of lines) {
          const t = line.trim();
          if (!t || t.startsWith('#')) continue;
          const idx = t.indexOf('=');
          if (idx > 0) {
            const k = t.slice(0, idx).trim();
            let v = t.slice(idx + 1).trim();
            if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
              v = v.slice(1, -1);
            }
            if (!process.env[k]) {
              process.env[k] = v;
            }
          }
        }
        break;
      } catch (err) {}
    }
  }
})();
`;
  if (!serverContent.includes('[Standalone Bootstrap]')) {
    fs.writeFileSync(serverJsPath, envLoader + '\n' + serverContent, 'utf8');
  }
}

// 8. Neutralize any hard process.exit(1) in traced playwright-core bootstrap
const pwBootstrapCandidates = [
  path.join(STANDALONE_DIR, 'node_modules', 'playwright-core', 'lib', 'bootstrap.js'),
  path.join(STANDALONE_DIR, 'node_modules', 'playwright', 'node_modules', 'playwright-core', 'lib', 'bootstrap.js'),
];
for (const pwBootstrap of pwBootstrapCandidates) {
  if (fs.existsSync(pwBootstrap)) {
    try {
      console.log(`-> Hardening Playwright bootstrap at ${pwBootstrap}...`);
      let pwContent = fs.readFileSync(pwBootstrap, 'utf8');
      if (pwContent.includes('process.exit(1)')) {
        pwContent = pwContent.replace(
          'process.exit(1);',
          'console.warn("[WARNING] Playwright Node.js version requirement not met. Playwright features disabled."); throw new Error("Playwright requires Node.js 20 or higher.");'
        );
        fs.writeFileSync(pwBootstrap, pwContent, 'utf8');
      }
    } catch (err) {
      console.warn(`[pack-standalone] Warning hardening ${pwBootstrap}:`, err.message);
    }
  }
}

console.log('✅ Standalone production bundle assembled successfully at .next/standalone');
