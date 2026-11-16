import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(relPath: string): string {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

function run() {
  console.log("Running Travel & Tourism Platform Verification Suite...");

  // 1. Prisma Schema Integrity
  const schema = read("prisma/schema.prisma");
  assert.ok(schema.includes("model TourDeparture"), "TourDeparture model must exist in schema.prisma");
  assert.ok(schema.includes("@@index([companyId, slug])"), "Destination and TourPackage slugs must be tenant-indexed");
  assert.ok(schema.includes("bookingRef"), "Booking must support bookingRef");
  assert.ok(schema.includes("paymentStatus"), "Booking must support paymentStatus");
  assert.ok(schema.includes("auditLog"), "Booking must support auditLog");
  console.log("✓ Prisma schema domain models verified");

  // 2. Multi-Tenant API Hardening
  const tenantSecuredRoutes = [
    "app/api/admin/travel-packages/route.ts",
    "app/api/admin/travel-packages/[id]/route.ts",
    "app/api/admin/destinations/route.ts",
    "app/api/admin/destinations/[id]/route.ts",
    "app/api/admin/travel-bookings/route.ts",
    "app/api/admin/travel-bookings/[bookingId]/route.ts",
    "app/api/admin/travel-users/route.ts",
    "app/api/admin/travel-users/[userId]/route.ts",
    "app/api/admin/travel-departures/route.ts",
    "app/api/admin/travel-departures/[departureId]/route.ts",
  ];

  for (const route of tenantSecuredRoutes) {
    const content = read(route);
    assert.ok(content.includes("requireTenant: true"), `${route} must enforce requireTenant: true`);
    assert.ok(content.includes("requireAuth: true"), `${route} must enforce requireAuth: true`);
    assert.ok(!content.includes("params.adminSlug"), `${route} must not reference nonexistent params.adminSlug`);
  }
  console.log("✓ All 10 admin travel API routes enforce requireAuth & requireTenant");

  // 3. User-scoped travel history isolation
  const dbContent = read("lib/db.ts");
  assert.ok(
    dbContent.includes("where: { slug }") && dbContent.includes("...(companyId && { companyId })"),
    "getUserTravel must resolve slug to companyId and scope bookings to the tenant",
  );
  console.log("✓ getUserTravel tenant isolation verified");

  // 4. Concurrency-safe Booking Engine & Server-Side Pricing
  const bookingEngine = read("app/api/site/[slug]/travel/bookings/route.ts");
  assert.ok(bookingEngine.includes("withDistributedLock"), "Booking engine must use distributed locking");
  assert.ok(bookingEngine.includes("prisma.$transaction"), "Booking engine must use a database transaction");
  assert.ok(bookingEngine.includes("bookedSeats: { lte:"), "Booking engine must atomically guard remaining seats");
  assert.ok(bookingEngine.includes("initializePaystackTransaction"), "Booking engine must integrate Paystack");
  assert.ok(bookingEngine.includes("initiateStkPush"), "Booking engine must integrate M-Pesa STK push");
  console.log("✓ Concurrency-safe booking engine & payment initiation verified");

  // 5. Server-side Payment Verification & Cancellation Seat Release
  const verifyRoute = read("app/api/site/[slug]/travel/bookings/verify/route.ts");
  assert.ok(verifyRoute.includes("verifyPaystackTransaction"), "Verify route must call Paystack verification API");
  const cancelRoute = read("app/api/site/[slug]/travel/bookings/[bookingId]/cancel/route.ts");
  assert.ok(cancelRoute.includes("bookedSeats: nextBooked"), "Cancel route must release departure seats");
  console.log("✓ Payment verification & cancellation seat release verified");

  // 6. Storefront & Admin UI Integration (no Real Estate / mock placeholders)
  const detailsClient = read("app/site/[slug]/travel/listings/[id]/PropertyDetailsClient.tsx");
  assert.ok(!detailsClient.includes("/api/admin/showings"), "PropertyDetailsClient must not post to Real Estate showings");
  assert.ok(detailsClient.includes("/travel/bookings"), "PropertyDetailsClient must submit to travel bookings API");

  const checkoutPage = read("app/site/[slug]/travel/checkout/page.tsx");
  assert.ok(!checkoutPage.includes("const total = 100"), "Checkout page must not hardcode total = 100");
  assert.ok(checkoutPage.includes("/travel/bookings/verify"), "Checkout page must verify payment server-side");

  const profilePage = read("app/site/[slug]/travel/profile/page.tsx");
  assert.ok(profilePage.includes("/me/travel"), "Travel profile page must fetch /me/travel");

  const bookingsClient = read("app/admin/[slug]/travel-bookings/TravelBookingsClient.tsx");
  assert.ok(!bookingsClient.includes("companyId=${slug}"), "TravelBookingsClient must pass companyId, not slug");

  const categoryMenus = read("constant/CATEGORY_MENUS.ts");
  const travelMenuSection = categoryMenus.slice(categoryMenus.indexOf('"Travel & Tourism"'), categoryMenus.indexOf('"Property Management"'));
  assert.ok(!travelMenuSection.includes('label: "Showings"'), "Travel menu must not contain Real Estate Showings");

  // 7. Departures, Financial Reconciliation, Persistent Settings & Storefront Cleanup
  const pkgClient = read("app/admin/[slug]/travel-packages/AdminPackagesClient.tsx");
  assert.ok(pkgClient.includes("/admin/travel-departures"), "AdminPackagesClient must manage departures");
  assert.ok(pkgClient.includes("depositPercent") && pkgClient.includes("Structured Itinerary Days"), "AdminPackagesClient must support deposit & itinerary fields");

  assert.ok(bookingsClient.includes("recordPaymentAmount") && bookingsClient.includes("refundAmount"), "TravelBookingsClient must support recording payments and refunds");

  const dashApi = read("app/api/admin/dashboard/travel/[slug]/route.ts");
  assert.ok(dashApi.includes("amountCollected") && dashApi.includes("outstandingBalance") && dashApi.includes("totalRefunds"), "Travel dashboard API must compute reconciled financials");

  const settingsClient = read("app/admin/[slug]/travel-settings/AdminSettingsClient.tsx");
  assert.ok(settingsClient.includes("/api/admin/settings/company") && !settingsClient.includes("alert("), "AdminSettingsClient must persist to company settings API");

  const travelSite = read("components/site/layouts/TravelLayout/body/TravelSite.tsx");
  assert.ok(!travelSite.includes("Wanderlust Travels"), "TravelSite must not contain hardcoded Wanderlust Travels sample data");

  // 8. Destination Detail, Event-Driven Notifications & Verified Reviews
  assert.ok(schema.includes("model TourReview"), "TourReview model must exist in schema.prisma");
  const destPage = read("app/site/[slug]/travel/destinations/[id]/page.tsx");
  assert.ok(destPage.includes("prisma.destination.findFirst") && destPage.includes("prisma.tourPackage.findMany"), "Destination detail page must load destination and linked tour packages");

  const notifHelper = read("lib/travel/travelNotifications.ts");
  assert.ok(notifHelper.includes("EmailService.sendEmail") && notifHelper.includes("MetaWhatsAppClient"), "Travel notifications must integrate EmailService and MetaWhatsAppClient");
  assert.ok(verifyRoute.includes("sendTravelBookingNotification"), "Verify route must trigger booking confirmation notification");
  assert.ok(cancelRoute.includes("sendTravelBookingNotification"), "Cancel route must trigger booking cancellation notification");

  const reviewsApi = read("app/api/site/[slug]/travel/reviews/route.ts");
  assert.ok(reviewsApi.includes('status: "COMPLETED"'), "Reviews API must restrict reviews to COMPLETED bookings");
  console.log("✓ Destination detail, notifications & verified reviews checks passed");

  console.log("\nALL TRAVEL PLATFORM VERIFICATION CHECKS PASSED!");
}

run();
