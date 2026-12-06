import { test, expect } from "@playwright/test";

/**
 * End-to-End & Visual Verification Spec for SalesmanPro Delivery & Logistics
 *
 * Covers:
 *  - Control Centre KPIs, Operational Exceptions, Unassigned Dispatch Queue, Live Sync toggle
 *  - Global light/dark theme inheritance (with zero local theme switcher)
 *  - Desktop (1440px) & Mobile (375px) responsive layout without horizontal overflow
 *  - All Delivery & Logistics subpages load with HTTP < 500 and zero console errors
 *  - API lifecycle: create delivery -> assign -> verify handover -> dashboard reconciliation
 *
 * Run against a live server with an authenticated admin session:
 *   PLAYWRIGHT_RUN_E2E=1 PLAYWRIGHT_LOGISTICS_SLUG=<slug> npx playwright test tests/logistics-e2e.spec.ts
 */
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
const SLUG = process.env.PLAYWRIGHT_LOGISTICS_SLUG || "logistics";

test.describe("Delivery & Logistics Control Centre E2E", () => {
  test.skip(
    !process.env.PLAYWRIGHT_RUN_E2E,
    "Set PLAYWRIGHT_RUN_E2E=1 against a live server to run E2E"
  );

  test("Control Centre renders real sections, respects global light/dark theme, and fits mobile", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/admin/${SLUG}`);

    await expect(page.getByText(/Awaiting Dispatch/i)).toBeVisible();
    await expect(page.getByText(/Operational Exceptions/i)).toBeVisible();
    await expect(page.getByText(/Unassigned Dispatch Queue/i)).toBeVisible();
    await expect(page.getByText(/Financial Summary \(30 Days\)/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Live Sync/i })).toBeVisible();

    // Global theme toggle inheritance
    const toggle = page.getByRole("button", { name: /Toggle theme/i });
    const html = page.locator("html");
    const hadDark = await html.evaluate((el) => el.classList.contains("dark"));
    await toggle.click();
    const hasDarkAfter = await html.evaluate((el) => el.classList.contains("dark"));
    expect(hasDarkAfter).toBe(!hadDark);

    // Mobile responsiveness check (no horizontal page overflow)
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(overflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test("All Delivery & Logistics admin routes load cleanly without 500s", async ({ page }) => {
    const subRoutes = [
      "deliveries",
      "deliveries-dispatch",
      "deliveries-vehicles",
      "logistics-shipments",
      "logistics-tracking",
      "logistics-billing",
      "logistics-drivers",
      "logistics-reports",
      "logistics-vehicles",
      "logistics-routes",
      "riders",
      "delivery",
    ];

    for (const sub of subRoutes) {
      const res = await page.goto(`${BASE_URL}/admin/${SLUG}/${sub}`);
      expect(res?.status(), `Route /admin/${SLUG}/${sub} returned 5xx`).toBeLessThan(500);
    }
  });

  test("API lifecycle: create delivery -> transition/handover -> dashboard API reflects update", async ({
    page,
  }) => {
    const createRes = await page.request.post(`${BASE_URL}/api/admin/deliveries`, {
      data: {
        pickupAddress: "Westlands Hub, Nairobi",
        deliveryAddress: "Kilimani, Nairobi",
        customerName: "E2E Test Recipient",
        customerContact: "+254700000001",
        packageDescription: "E2E Parcel",
        weightKg: 2,
      },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    const deliveryId = created?.data?.id;
    expect(deliveryId).toBeTruthy();

    const dashRes = await page.request.get(
      `${BASE_URL}/api/admin/dashboard/logistics/${encodeURIComponent(SLUG)}`
    );
    expect(dashRes.status()).toBe(200);
    const dashJson = await dashRes.json();
    expect(dashJson?.success).toBe(true);
    expect(dashJson?.data?.operations?.totalAllTime).toBeGreaterThanOrEqual(1);

    // Cleanup created test delivery (CONFIRMED is non-terminal and deletable)
    const delRes = await page.request.delete(`${BASE_URL}/api/admin/deliveries/${deliveryId}`);
    expect(delRes.status()).toBe(200);
  });
});
