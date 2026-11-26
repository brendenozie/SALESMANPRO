const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const OUT_DIR = "C:/Users/Brenden/.gemini/antigravity/brain/fbbf7f47-04be-4940-a493-712f29faf3ed/scratch";
const BASE_URL = "http://127.0.0.1:3000";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const PROD_TARGETS = [
  { templateId: "ecommerce-baby@v1", slug: "baby-duka", vertical: "E-Commerce (Baby)" },
  { templateId: "ecommerce-default@v1", slug: "duka-yangu", vertical: "E-Commerce (General)" },
  { templateId: "ecommerce-cake@v1", slug: "cake-duka", vertical: "E-Commerce (Bakery)" },
  { templateId: "ecommerce-accessories@v1", slug: "automotive-store", vertical: "Automotive Commerce" },
  { templateId: "automotive@v1", slug: "automotive", vertical: "Automotive Showcase" },
  { templateId: "events@v1", slug: "event-ticketing", vertical: "Events & Ticketing" },
  { templateId: "courses@v1", slug: "educational-online-courses", vertical: "Online Courses" },
  { templateId: "school@v1", slug: "school-portal-demo", vertical: "School Management" },
  { templateId: "real-estate@v1", slug: "real-estate", vertical: "Real Estate" },
  { templateId: "property-management@v1", slug: "property-management", vertical: "Property Management" },
  { templateId: "media@v1", slug: "media-entertainment", vertical: "Media & Short-Form" },
  { templateId: "healthcare@v1", slug: "healthcare-clinics", vertical: "Healthcare & Clinics" },
  { templateId: "restaurant@v1", slug: "restaurant-food-delivery", vertical: "Restaurant & Food" },
  { templateId: "fitness@v1", slug: "fitness-wellness", vertical: "Fitness & Wellness" },
  { templateId: "travel@v1", slug: "travel-tourism", vertical: "Travel & Tourism" },
  { templateId: "nonprofit@v1", slug: "nonprofit-community", vertical: "Nonprofit & Charity" },
  { templateId: "services@v1", slug: "service-provider", vertical: "Service Provider" },
  { templateId: "barbershop@v1", slug: "barbershop", vertical: "Barbershop" },
  { templateId: "drycleaning@v1", slug: "drycleaning", vertical: "Drycleaning" },
  { templateId: "saas@v1", slug: "saas-platform-demo", vertical: "SaaS Platform" },
];

async function measureOne(browser, target) {
  const url = `${BASE_URL}/site/${target.slug}`;
  const res = {
    ...target,
    url,
    httpStatus: null,
    ttfbMs: null,
    fcpMs: null,
    lcpMs: null,
    cls: null,
    brokenImgs: 0,
    totalImgs: 0,
    consoleErrs: 0,
    runtimeCrash: false,
    mobileOverflowX: false,
    tabletOverflowX: false,
    desktopOverflowX: false,
    adminGuardOk: false,
    error: null,
  };

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();

  await page.addInitScript(() => {
    window.__PERF__ = { lcp: null, cls: 0, fcp: null };
    try {
      new PerformanceObserver((list) => {
        const e = list.getEntries();
        if (e.length) window.__PERF__.lcp = Math.round(e[e.length - 1].startTime);
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__PERF__.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (e.name === "first-contentful-paint") window.__PERF__.fcp = Math.round(e.startTime);
      }).observe({ type: "paint", buffered: true });
    } catch {}
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      res.consoleErrs++;
      if (/ReferenceError|TypeError|Unhandled|Cannot read/i.test(msg.text())) {
        res.runtimeCrash = true;
      }
    }
  });
  page.on("pageerror", () => {
    res.runtimeCrash = true;
  });

  try {
    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30000 }).catch(() =>
      page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 })
    );
    res.httpStatus = resp ? resp.status() : null;
    await page.waitForTimeout(800);

    const m = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const ttfb = nav ? Math.round(nav.responseStart - nav.requestStart) : null;
      const imgs = Array.from(document.querySelectorAll("img"));
      return {
        ttfb,
        fcp: window.__PERF__?.fcp ?? null,
        lcp: window.__PERF__?.lcp ?? null,
        cls: Math.round((window.__PERF__?.cls ?? 0) * 1000) / 1000,
        totalImgs: imgs.length,
        brokenImgs: imgs.filter((i) => i.complete && i.naturalWidth === 0).length,
        desktopOverflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
      };
    });
    Object.assign(res, {
      ttfbMs: m.ttfb,
      fcpMs: m.fcp,
      lcpMs: m.lcp,
      cls: m.cls,
      totalImgs: m.totalImgs,
      brokenImgs: m.brokenImgs,
      desktopOverflowX: m.desktopOverflowX,
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    res.mobileOverflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(150);
    res.tabletOverflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);

    await page.goto(`${BASE_URL}/admin/${target.slug}`, { waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
    res.adminGuardOk = page.url().includes("/signin");
  } catch (err) {
    res.error = String(err?.message || err).slice(0, 180);
  } finally {
    await context.close();
  }
  return res;
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  // Warm up 1 request
  await measureOne(browser, PROD_TARGETS[1]);

  const results = [];
  for (let i = 0; i < PROD_TARGETS.length; i++) {
    const r = await measureOne(browser, PROD_TARGETS[i]);
    results.push(r);
    console.log(
      `[${i + 1}/${PROD_TARGETS.length}] ${r.templateId} (${r.slug}) | HTTP ${r.httpStatus} | TTFB=${r.ttfbMs}ms FCP=${r.fcpMs}ms LCP=${r.lcpMs}ms CLS=${r.cls} | crash=${r.runtimeCrash} mobOvf=${r.mobileOverflowX} adminGuard=${r.adminGuardOk ? "OK" : "CHECK"}`
    );
  }
  fs.writeFileSync(path.join(OUT_DIR, "prod-cwv-results.json"), JSON.stringify(results, null, 2));
  await browser.close();
  console.log("PROD CWV BENCHMARK COMPLETE!");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
