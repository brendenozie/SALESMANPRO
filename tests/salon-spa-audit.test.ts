/**
 * tests/salon-spa-audit.test.ts
 *
 * Regression & functional verification suite for the Salon & Spa vertical audit:
 * - Vertical taxonomy resolution & AdminLayout sidebar aliases
 * - CATEGORY_MENUS["Salon & Spa"] route completeness & deduplication
 * - Global light/dark mode compliance (no local darkMode toggles)
 * - Salon & Spa dashboard vertical adaptation & metrics contract
 * - Appointment-to-POS settlement & payment synchronization continuity
 */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { resolveVerticalTaxonomy } from "../lib/vertical-dashboard-resolver";
import { getCategoryMenus } from "../constant/CATEGORY_MENUS";

const ROOT = path.resolve(__dirname, "..");

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function runTests() {
  console.log("=== Salon & Spa Audit & Regression Tests ===");

  // 1. Vertical taxonomy resolution for Salon & Spa variants
  for (const input of [
    { category: "Salon & Spa", variant: null },
    { category: "Salon", variant: null },
    { category: "Spa", variant: null },
    { category: "Booking & Appointments", variant: "Luxury Salon & Spa Bookings" },
    { category: "Booking & Appointments", variant: null, website: { templateKey: "salon-bookings@v1" } },
  ]) {
    const resolved = resolveVerticalTaxonomy(input, "salon-spa-demo");
    assert.strictEqual(
      resolved.verticalKey,
      "salon-spa",
      `Expected salon-spa for ${JSON.stringify(input)}, got ${resolved.verticalKey}`,
    );
    assert.strictEqual(resolved.menuCategoryType, "Salon & Spa");
  }
  console.log("  ✓ Vertical taxonomy resolves all Salon & Spa variants to salon-spa");

  // 2. AdminLayout aliases map salon/spa to "Salon & Spa" (never Barbershop)
  const adminLayoutSrc = readSrc("components/AdminLayout.tsx");
  assert(
    adminLayoutSrc.includes('"salon": "Salon & Spa"') &&
      adminLayoutSrc.includes('"spa": "Salon & Spa"') &&
      adminLayoutSrc.includes('"salon-spa": "Salon & Spa"'),
    "AdminLayout ALIASES must map salon/spa/salon-spa to Salon & Spa",
  );
  assert(
    !adminLayoutSrc.includes('"salon": "Barbershop"'),
    'AdminLayout ALIASES must not map "salon" to "Barbershop"',
  );
  console.log("  ✓ AdminLayout sidebar aliases route salon/spa to Salon & Spa");

  // 3. CATEGORY_MENUS["Salon & Spa"] completeness, no duplicates, and all routes exist
  const menus = getCategoryMenus("test-salon", "ADMIN", "Ghuba Enterprise", true);
  const salonMenu = menus["Salon & Spa"];
  assert(Array.isArray(salonMenu) && salonMenu.length > 0, "Salon & Spa menu must exist");

  const labels = salonMenu.map((m) => m.label);
  const pkgCount = labels.filter((l) => l === "Packages & Bundles").length;
  assert.strictEqual(pkgCount, 1, `Expected 1 Packages & Bundles entry, found ${pkgCount}`);

  const hrefs: string[] = [];
  for (const item of salonMenu) {
    if (item.href) hrefs.push(item.href);
    if (item.subItems) {
      for (const sub of item.subItems) {
        if (sub.href) hrefs.push(sub.href);
      }
    }
  }

  for (const required of [
    "/admin/test-salon/service-pos",
    "/admin/test-salon/appointments",
    "/admin/test-salon/calendar",
    "/admin/test-salon/services",
    "/admin/test-salon/categories",
    "/admin/test-salon/staff-members",
    "/admin/test-salon/staff-schedules",
    "/admin/test-salon/inventory",
    "/admin/test-salon/promotions",
    "/admin/test-salon/reviews",
    "/admin/test-salon/revenuereport",
    "/admin/test-salon/packages",
    "/admin/test-salon/consumers",
    "/admin/test-salon/companyPaymentsDashboard",
  ]) {
    assert(hrefs.includes(required), `Salon & Spa menu missing route: ${required}`);
  }

  // Verify every /admin/test-salon/* href maps to an actual page.tsx
  for (const href of hrefs) {
    if (href.startsWith("/admin/test-salon/")) {
      const subPath = href.replace("/admin/test-salon/", "");
      const pageFile = path.join(ROOT, "app", "admin", "[slug]", subPath, "page.tsx");
      assert(fs.existsSync(pageFile), `Missing page.tsx for Salon & Spa menu href: ${href}`);
    }
  }
  console.log("  ✓ Salon & Spa sidebar menu has no duplicates and all routes resolve to existing pages");

  // 4. Global light/dark mode compliance across Salon & Spa admin surfaces
  for (const relPath of [
    "components/admin/BarbershopDashboardClient.tsx",
    "app/admin/[slug]/staff-members/StaffMembersClient.tsx",
    "app/admin/[slug]/loyalty/LoyaltyProgramClient.tsx",
    "app/admin/[slug]/settings/devices-sync/DevicesSyncAdminClient.tsx",
  ]) {
    const src = readSrc(relPath);
    assert(
      !src.includes("setDarkMode") && !src.includes("toggleTheme"),
      `${relPath} must not contain local darkMode/toggleTheme state`,
    );
    assert(
      !src.includes("document.documentElement.classList"),
      `${relPath} must not mutate document.documentElement.classList`,
    );
  }
  console.log("  ✓ Global light/dark mode compliance verified (no local toggles or DOM overrides)");

  // 5. Dashboard vertical adaptation & enhanced metrics
  const dashSrc = readSrc("components/admin/BarbershopDashboardClient.tsx");
  for (const token of [
    "Salon & Spa Overview",
    "Salon & Spa Command Center",
    "Active Stylists",
    "Salon POS",
    "SALON_BEAUTY",
    "Treatment Notes",
    "Walk-In Reception Queue",
    "Payment Methods",
    "Cancel Appointment?",
    "Mark as No-Show?",
    "utilizationPct",
    "recentReviews",
  ]) {
    assert(dashSrc.includes(token), `Dashboard missing expected Salon & Spa / operational token: ${token}`);
  }

  const serviceSrc = readSrc("lib/services/barbershopDashboard.ts");
  for (const metric of [
    "walkInsToday",
    "serviceRevenuePeriod",
    "productSalesPeriod",
    "discountsPeriod",
    "outOfStockCount",
    "inventoryValuation",
    "reviewsCount",
    "averageRating",
    "utilizationPct",
  ]) {
    assert(serviceSrc.includes(metric), `barbershopDashboard.ts missing metric: ${metric}`);
  }
  console.log("  ✓ Salon & Spa dashboard adaptation and real-data metrics verified");

  // 6. Appointment-to-POS & Payment Continuity
  const servicePosPageSrc = readSrc("app/admin/[slug]/service-pos/page.tsx");
  const bookingPreloadMatches = servicePosPageSrc.match(/\[SERVICE_POS_BOOKING_PRELOAD\]/g) || [];
  assert.strictEqual(
    bookingPreloadMatches.length,
    1,
    `Expected 1 SERVICE_POS_BOOKING_PRELOAD block, found ${bookingPreloadMatches.length}`,
  );

  const serviceOrdersSrc = readSrc("app/api/shop/serviceOrders/route.ts");
  assert(
    serviceOrdersSrc.includes("existingBookingToSettle") &&
      serviceOrdersSrc.includes("Settled in Service POS"),
    "serviceOrders API must support settling an existing ServiceBooking without duplicating it",
  );

  const bookingsApiSrc = readSrc("app/api/services/bookings/route.ts");
  assert(
    bookingsApiSrc.includes("syncAuthoritativePayment") &&
      bookingsApiSrc.includes("ADMIN_BOOKING_PAYMENT") &&
      bookingsApiSrc.includes("beautyProfile"),
    "PATCH /api/services/bookings must sync CustomerOrder + Payment and persist beautyProfile",
  );
  console.log("  ✓ Appointment-to-POS settlement and payment sync continuity verified");

  // 7. Phase 2-4 World-Class Features: Timeline Grid, Skill Matrix, No-Show Deposit, Rebooking, POS Split, Storefront Parity
  const schedModalSrc = readSrc("app/admin/[slug]/appointments/ScheduleSessionModal.tsx");
  assert(
    !schedModalSrc.includes('vertical: "CONSULTANCY"'),
    "ScheduleSessionModal must not hardcode vertical: CONSULTANCY",
  );

  assert(
    fs.existsSync(path.join(ROOT, "components/admin/SalonTimelineGrid.tsx")),
    "SalonTimelineGrid.tsx must exist",
  );
  assert(
    dashSrc.includes("SalonTimelineGrid") &&
      dashSrc.includes("scheduleViewMode") &&
      dashSrc.includes("beautyProfileDraft") &&
      dashSrc.includes("isOverdueRebook"),
    "Dashboard must integrate SalonTimelineGrid, structured beautyProfileDraft, and overdue rebooking",
  );

  const availSrc = readSrc("lib/services/availabilityEngine.ts");
  const lifecycleSrc = readSrc("lib/services/serviceLifecycle.ts");
  assert(
    availSrc.includes("qualifiedServiceIds") &&
      lifecycleSrc.includes("qualifiedServiceIds") &&
      lifecycleSrc.includes("priorNoShows"),
    "Availability and lifecycle engines must enforce Skill Matrix (qualifiedServiceIds) and repeat no-show deposit protection",
  );

  const posSrc = readSrc("app/admin/[slug]/service-pos/AdminPOSClient.tsx");
  assert(
    posSrc.includes("Assign staff for") && posSrc.includes("assignedStaffId: item.assignedStaffId"),
    "Service POS must support per-line-item staff assignment",
  );

  const storefrontBookingSrc = readSrc("components/site/layouts/SalonBookingsLayout/components/BookingForm/index.tsx");
  assert(
    storefrontBookingSrc.includes("/api/services/availability") &&
      storefrontBookingSrc.includes("bookings/checkout"),
    "SalonBookingsLayout BookingForm must fetch live availability slots and route to tenant checkout",
  );
  console.log("  ✓ Timeline Grid, Skill Matrix, Formula Profile, No-Show Deposits, Rebooking, POS Split & Storefront Parity verified");

  // 8. Autonomous Retention, Payouts, Backbar, Rooms/Proportional Timeline, Skill Matrix UI, WhatsApp AI & Media Upload
  const reminderSrc = readSrc("lib/services/bookingReminderNotifier.ts");
  const cronSrc = readSrc("workers/cron-worker.ts");
  assert(
    reminderSrc.includes("scanAndSendOverdueRebookingNudges") &&
      reminderSrc.includes("buildSignedTrackingToken") &&
      cronSrc.includes("scanAndSendUpcomingBookingReminders(2)") &&
      cronSrc.includes("scanAndSendOverdueRebookingNudges"),
    "Cron worker and reminder notifier must handle 24h + 2h reminders, signed links, and overdue rebooking nudges",
  );

  assert(
    lifecycleSrc.includes("BACKBAR_DEDUCTED") && lifecycleSrc.includes("backbarConsumables"),
    "serviceLifecycle must auto-deduct backbar consumables on booking completion",
  );

  assert(
    dashSrc.includes("Export Payout Sheet") &&
      dashSrc.includes("/api/services/recurring") &&
      dashSrc.includes("/api/media/upload-session"),
    "Dashboard must support Payout Sheet CSV export, recurring series bookings, and direct photo upload",
  );

  const timelineSrc = readSrc("components/admin/SalonTimelineGrid.tsx");
  assert(
    timelineSrc.includes("Room / Chair") &&
      timelineSrc.includes("spanHeight") &&
      timelineSrc.includes("showNowLine"),
    "SalonTimelineGrid must support Room/Chair toggle, proportional block heights, and live current-time indicator",
  );

  const accessDrawerSrc = readSrc("app/admin/[slug]/staff-members/StaffAccessDrawer.tsx");
  const staffApiSrc = readSrc("app/api/admin/staff/[id]/route.ts");
  assert(
    accessDrawerSrc.includes("Service Qualifications (Skill Matrix)") &&
      accessDrawerSrc.includes("qualifiedServiceIds") &&
      staffApiSrc.includes("qualifiedServiceIds"),
    "StaffAccessDrawer and staff PUT API must support visual Skill Matrix management",
  );

  const waServiceSrc = readSrc("lib/whatsapp/actions/services/getServiceAvailability.ts");
  assert(
    waServiceSrc.includes("staffName") && waServiceSrc.includes("assignedStaffId"),
    "WhatsApp AI getServiceAvailability & bookService must support stylist resolution",
  );
  console.log("  ✓ Autonomous reminders, Payout CSV, Backbar auto-deduction, Room Timeline, Skill Matrix UI, WhatsApp AI & Media Upload verified");

  // 9. Backbar Consumables Picker, Package Balance Badge, Room Selector & PM2 cron-worker registration
  const advTabSrc = readSrc("app/admin/[slug]/services/components/ServiceAdvancedOptionsTab.tsx");
  const svcFormSrc = readSrc("app/admin/[slug]/services/components/ServiceListingForm.tsx");
  assert(
    advTabSrc.includes("backbarConsumables") &&
      advTabSrc.includes("Backbar / Consumables Auto-Deduction") &&
      svcFormSrc.includes("setMarketListingForm={setMarketListingForm}"),
    "ServiceAdvancedOptionsTab and ServiceListingForm must expose Backbar Consumables Picker",
  );

  assert(
    serviceSrc.includes("activePackageSessionsRemaining") &&
      dashSrc.includes("activePackageSessionsRemaining") &&
      dashSrc.includes("Treatment Room / Chair"),
    "Dashboard must surface active package sessions remaining and Room / Chair selector",
  );

  const ecoSrc = readSrc("ecosystem.config.js");
  assert(
    ecoSrc.includes("name: 'cron-worker'") && ecoSrc.includes("'cron-worker.js'"),
    "ecosystem.config.js must register cron-worker for production reminders and renewals",
  );
  console.log("  ✓ Backbar Consumables Picker, Package Balance Badge, Room Selector & PM2 cron-worker verified");

  console.log("=== ALL SALON & SPA AUDIT TESTS PASSED ===");
}

runTests();
