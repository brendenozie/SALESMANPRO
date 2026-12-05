import { test, expect } from "@playwright/test";

/**
 * End-to-End Verification Spec for SalesmanPro Fitness & Wellness Admin
 * Covers: Dashboard load, global light/dark theme toggle, members, memberships,
 * check-in kiosk, and class bookings.
 *
 * Requires running Next.js server (PLAYWRIGHT_BASE_URL) and seeded admin session.
 */
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
const SLUG = process.env.PLAYWRIGHT_FITNESS_SLUG || "gym-admin";

test.describe("Fitness & Wellness Admin E2E", () => {
  test.skip(!process.env.PLAYWRIGHT_RUN_E2E, "Set PLAYWRIGHT_RUN_E2E=1 against a live server to run E2E");

  test("Dashboard renders KPIs and respects global light/dark theme toggle", async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/${SLUG}`);
    await expect(page.getByText(/Fitness & Wellness/i)).toBeVisible();
    await expect(page.getByText(/Active Memberships/i)).toBeVisible();
    await expect(page.getByText(/Monthly Revenue/i)).toBeVisible();
    await expect(page.getByText(/Class Capacity & Waitlists/i)).toBeVisible();

    const toggle = page.getByRole("button", { name: /Toggle theme/i });
    const html = page.locator("html");
    const hadDark = await html.evaluate((el) => el.classList.contains("dark"));
    await toggle.click();
    const hasDarkAfter = await html.evaluate((el) => el.classList.contains("dark"));
    expect(hasDarkAfter).toBe(!hadDark);
  });

  test("Memberships, Check-In Kiosk, and Bookings routes load without error", async ({ page }) => {
    for (const sub of [
      "fitness-clients",
      "fitness-memberships",
      "fitness-check-in",
      "fitness-check-in/kiosk",
      "fitness-bookings",
      "fitness-reports",
      "fitness-settings",
    ]) {
      const res = await page.goto(`${BASE_URL}/admin/${SLUG}/${sub}`);
      expect(res?.status()).toBeLessThan(500);
    }
  });
});
