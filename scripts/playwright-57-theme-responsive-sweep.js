/**
 * scripts/playwright-57-theme-responsive-sweep.js
 *
 * Live Multi-Viewport Playwright Responsive & Runtime Integrity Sweep.
 * Tests active SalesmanPro theme storefronts across all 7 required viewports:
 *   375px, 390px, 430px, 768px, 1024px, 1280px, 1440px
 *
 * Checks per theme & viewport:
 *   - HTTP 200 status & non-empty render
 *   - Horizontal overflow (scrollWidth > innerWidth + 2)
 *   - Uncaught pageerror exceptions & console errors
 *   - Hero section bounding box & visibility
 *   - Broken <img> count (complete && naturalWidth === 0)
 */

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const BASE_URL = process.env.SWEEP_BASE_URL || "http://localhost:3000";
const VIEWPORTS = [
  { name: "mobile-sm", width: 375, height: 812 },
  { name: "mobile-std", width: 390, height: 844 },
  { name: "mobile-lg", width: 430, height: 932 },
  { name: "tablet-portrait", width: 768, height: 1024 },
  { name: "tablet-landscape", width: 1024, height: 768 },
  { name: "desktop", width: 1280, height: 800 },
  { name: "desktop-lg", width: 1440, height: 900 },
];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

function findBrowserExecutable() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.status < 500) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

async function main() {
  const exe = findBrowserExecutable();
  if (!exe) {
    console.error("NO_BROWSER_EXECUTABLE_FOUND");
    process.exit(1);
  }
  console.log("BROWSER_EXECUTABLE:", exe);

  const ready = await waitForServer(`${BASE_URL}/api/health`).catch(() => false) ||
                await waitForServer(`${BASE_URL}/`).catch(() => false);
  if (!ready) {
    console.error("SERVER_NOT_READY_AT:", BASE_URL);
    process.exit(1);
  }

  // Load active store slugs from discovery snapshot (or CLI override)
  const snapshotPath =
    process.env.SNAPSHOT_PATH ||
    "C:\\Users\\Brenden\\.gemini\\antigravity\\brain\\acbb37cf-701e-4582-9f32-0cbd6cad29b3\\scratch\\deep_audit_57_results.json";

  let targets = [];
  if (fs.existsSync(snapshotPath)) {
    const snap = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
    for (const t of snap.report) {
      const activeStore = t.stores.find((s) => s.isActive);
      if (activeStore) {
        targets.push({ id: t.id, name: t.name, slug: activeStore.slug });
      }
    }
  }

  // Optional CLI filter: --limit=N or --slugs=baby-duka,cake-duka
  const slugsArg = process.argv.find((a) => a.startsWith("--slugs="));
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  if (slugsArg) {
    const wanted = new Set(slugsArg.split("=")[1].split(",").map((s) => s.trim()));
    targets = targets.filter((t) => wanted.has(t.slug));
  }
  if (limitArg) {
    targets = targets.slice(0, Number(limitArg.split("=")[1]) || 10);
  }

  console.log(`SWEEP_TARGETS: ${targets.length} active themes across ${VIEWPORTS.length} viewports`);

  const browser = await chromium.launch({
    executablePath: exe,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });

  const results = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();

  for (const target of targets) {
    const url = `${BASE_URL}/site/${target.slug}`;
    const pageErrors = [];
    const consoleErrors = [];
    const onPageError = (e) => pageErrors.push(e.message);
    const onConsole = (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 140));
    };
    page.on("pageerror", onPageError);
    page.on("console", onConsole);

    const entry = {
      id: target.id,
      name: target.name,
      slug: target.slug,
      url,
      httpStatus: 0,
      viewports: {},
      overflowViewports: [],
      pageErrors: [],
      consoleErrorsCount: 0,
    };

    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      entry.httpStatus = resp ? resp.status() : 0;
      await page.waitForTimeout(1200);

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(250);

        const metrics = await page.evaluate(() => {
          const docEl = document.documentElement;
          const scrollWidth = docEl.scrollWidth;
          const innerWidth = window.innerWidth;
          const overflowPx = Math.max(0, scrollWidth - innerWidth);

          const hero = document.querySelector("#section-hero, [data-editor-section='hero'], section");
          const heroRect = hero ? hero.getBoundingClientRect() : null;

          const imgs = Array.from(document.querySelectorAll("img"));
          const brokenImgs = imgs.filter((i) => i.complete && i.naturalWidth === 0).length;

          return {
            scrollWidth,
            innerWidth,
            overflowPx,
            heroHeight: heroRect ? Math.round(heroRect.height) : 0,
            totalImgs: imgs.length,
            brokenImgs,
          };
        });

        entry.viewports[vp.width] = metrics;
        if (metrics.overflowPx > 2) {
          entry.overflowViewports.push(`${vp.width}px(+${metrics.overflowPx}px)`);
        }
      }
    } catch (err) {
      entry.pageErrors.push(`NAV_ERROR: ${err.message}`);
    }

    page.off("pageerror", onPageError);
    page.off("console", onConsole);
    entry.pageErrors.push(...pageErrors);
    entry.consoleErrorsCount = consoleErrors.length;
    results.push(entry);

    const statusTag =
      entry.httpStatus === 200 && entry.overflowViewports.length === 0 && entry.pageErrors.length === 0
        ? "PASS"
        : "WARN";
    console.log(
      `[${statusTag}] ${target.slug.padEnd(32)} | HTTP:${entry.httpStatus} | overflow:${entry.overflowViewports.length ? entry.overflowViewports.join(",") : "0"} | pageErr:${entry.pageErrors.length}`
    );
  }

  await browser.close();

  const outPath =
    process.env.SWEEP_OUT ||
    "C:\\Users\\Brenden\\.gemini\\antigravity\\brain\\acbb37cf-701e-4582-9f32-0cbd6cad29b3\\scratch\\playwright_viewport_sweep.json";
  fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), baseUrl: BASE_URL, results }, null, 2));

  const cleanCount = results.filter((r) => r.httpStatus === 200 && r.overflowViewports.length === 0 && r.pageErrors.length === 0).length;
  const overflowCount = results.filter((r) => r.overflowViewports.length > 0).length;
  const errCount = results.filter((r) => r.pageErrors.length > 0 || r.httpStatus !== 200).length;

  console.log(`\n=== PLAYWRIGHT SWEEP SUMMARY ===`);
  console.log(`TESTED: ${results.length} | CLEAN: ${cleanCount} | OVERFLOW: ${overflowCount} | ERRORS: ${errCount}`);
  console.log(`REPORT: ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
