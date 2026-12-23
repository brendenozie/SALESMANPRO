import assert from "assert";
import fs from "fs";
import path from "path";
import { canAccessRoute, AuthorizationContext } from "../lib/rbac/authorize";

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

function makeStaffContext(permissions: string[]): AuthorizationContext {
  return {
    authorized: true,
    httpStatus: 200,
    userId: "user_staff_1",
    userRole: "STAFF",
    companyId: "company_1",
    isSuperAdmin: false,
    isCompanyOwner: false,
    isStaff: true,
    staffProfileId: "staff_1",
    roleId: "role_1",
    roleName: "Gate Staff",
    accessScope: "COMPANY_WIDE",
    assignedLocationIds: [],
    permissions: permissions as any,
    permissionSet: new Set<string>(permissions),
    employmentStatus: "ACTIVE",
    authVersion: 1,
  };
}

function run() {
  console.log("=== Event & Ticketing Module Audit Verification Suite ===");
  let passed = 0;

  const check = (name: string, fn: () => void) => {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  };

  // 1. RBAC & Route Policies
  check("Check-in staff (services.view) can access manage-check-in and manage-attendees", () => {
    const ctx = makeStaffContext(["services.view"]);
    assert.strictEqual(canAccessRoute(ctx, "/admin/acme/manage-check-in").allowed, true);
    assert.strictEqual(canAccessRoute(ctx, "/admin/acme/manage-attendees").allowed, true);
  });

  check("Check-in staff (services.view only) is blocked from manage-event-orders and revenuereport", () => {
    const ctx = makeStaffContext(["services.view"]);
    assert.strictEqual(canAccessRoute(ctx, "/admin/acme/manage-event-orders").allowed, false);
    assert.strictEqual(canAccessRoute(ctx, "/admin/acme/revenuereport").allowed, false);
  });

  check("Order/Finance staff (orders.view) can access manage-event-orders", () => {
    const ctx = makeStaffContext(["orders.view"]);
    assert.strictEqual(canAccessRoute(ctx, "/admin/acme/manage-event-orders").allowed, true);
  });

  // 2. P0 API Security & Reliability Checks
  check("events/checkout defines rawAttendees, validates eventStatus & ticket rules, validates promoCode, and uses calculatedTotalAmount", () => {
    const src = read("app/api/events/checkout/route.ts");
    assert(src.includes("const rawAttendees = Array.from"), "rawAttendees must be defined");
    assert(src.includes("dbEvent.eventStatus === \"DRAFT\""), "must block DRAFT events");
    assert(src.includes("salesProblem(dbEvent)"), "must block cancelled and ended events");
    assert(src.includes("!dbTicket.isActive"), "must check isActive");
    assert(src.includes("dbTicket.minPerOrder"), "must check minPerOrder");
    assert(src.includes("total: calculatedTotalAmount"), "must pass the full calculatedTotalAmount to the payment provider");
    assert(src.includes("validateAndPricePromoCode"), "must validate promoCode");
    assert(src.includes("recordPromoCodeRedemption"), "must record promoCode redemption");
  });

  check("Payment webhooks reconcile EventTicketPurchase and expired pending inventory can be released", () => {
    const recon = read("lib/events/paymentReconciliation.ts");
    assert(recon.includes("reconcileEventTicketPayment"), "reconcileEventTicketPayment must exist");
    assert(recon.includes("releaseExpiredPendingEventPurchases"), "releaseExpiredPendingEventPurchases must exist");
    assert(read("lib/whatsapp/payments/mpesaCallbackHandler.ts").includes("reconcileEventTicketPayment"), "M-Pesa callback must reconcile event tickets");
    assert(read("app/api/webhooks/paystack/route.ts").includes("reconcileEventTicketPayment"), "Paystack webhook must reconcile event tickets");
    assert(read("app/api/webhooks/stripe/route.ts").includes("reconcileEventTicketPayment"), "Stripe webhook must reconcile event tickets");
    assert(read("app/api/webhooks/paypal/route.ts").includes("reconcileEventTicketPayment"), "PayPal webhook must reconcile event tickets");
    assert(read("app/api/admin/event-orders/reconcile-expired/route.ts").includes("releaseExpiredPendingEventPurchases"), "reconcile-expired route must exist");
  });

  check("check-in/scan uses atomic updateMany, rejects unpaid tickets, and guards ObjectId", () => {
    const src = read("app/api/admin/check-in/scan/route.ts");
    assert(src.includes("isValidObjectId(parsedTicketCode)"), "must guard ObjectId lookup");
    assert(src.includes("paymentStatus === \"PENDING\""), "must reject PENDING payments");
    assert(src.includes("eventTicketAttendee.updateMany"), "must use atomic updateMany");
    assert(src.includes("checkInStatus: \"PENDING\""), "must guard atomic claim on PENDING");
    assert(src.includes("requiredPermissions"), "must enforce requiredPermissions");
  });

  check("check-in/[registrationId] defines attendee, checks tenant, and rejects unpaid/cancelled", () => {
    const src = read("app/api/admin/check-in/[registrationId]/route.ts");
    const rule = read("lib/events/checkIn.ts");
    assert(src.includes("answerCheckIn("), "must use the shared check-in rule");
    assert(rule.includes("event: { companyId: input.companyId }"), "must enforce tenant isolation");
    assert(rule.includes("checkInProblem(attendee)"), "must reject unpaid and cancelled tickets");
    assert(src.includes("requiredPermissions"), "must enforce requiredPermissions");
  });

  check("events/[id]/tickets fixes ReferenceError and enforces tenant + permissions", () => {
    const src = read("app/api/admin/events/[id]/tickets/route.ts");
    assert(!src.includes("let resolvedCompanyId = companyId;"), "undefined companyId bug must be gone");
    assert(src.includes("requireTenant: true"), "must require tenant");
    assert(src.includes("requiredPermissions"), "must enforce requiredPermissions");
  });

  check("tickets/[id] and events/[id]/tickets/[ticketId] enforce tenant + permissions", () => {
    for (const f of [
      "app/api/admin/tickets/[id]/route.ts",
      "app/api/admin/events/[id]/tickets/[ticketId]/route.ts",
    ]) {
      const src = read(f);
      assert(src.includes("requireTenant: true"), `${f} must require tenant`);
      assert(src.includes("requiredPermissions"), `${f} must enforce requiredPermissions`);
      assert(src.includes("event: { companyId }"), `${f} must scope ticket queries to tenant`);
    }
  });

  check("event-orders/[id]/status enforces tenant, permissions, and maps COMPLETED -> PAID", () => {
    const src = read("app/api/admin/event-orders/[id]/status/route.ts");
    assert(src.includes("requireTenant: true"), "must require tenant");
    assert(src.includes("requiredPermissions"), "must enforce requiredPermissions");
    assert(src.includes("rawStatus === \"COMPLETED\" ? \"PAID\""), "must map COMPLETED to PAID");
  });

  check("event-attendees enforces tenant on GET and PATCH", () => {
    const src = read("app/api/admin/event-attendees/route.ts");
    assert(src.includes("companyId = context.companyId;") && !src.includes("searchParams.get(\"companyId\")"), "GET must take the company from the context only");
    assert(src.includes("setAttendeeStatus({"), "PATCH must use the shared rule, which verifies tenant ownership");
  });

  // 3. Dashboard & Global Theme Checks
  check("EventDashboardClient uses global theme, real KPIs, and valid admin routes", () => {
    const src = read("components/admin/EventDashboardClient.tsx");
    assert(!src.includes("bg-gray-950"), "must not hardcode bg-gray-950");
    assert(!src.includes("setTheme("), "must not have local theme toggle");
    assert(!src.includes("`${baseAdmin}/events`"), "must not have broken /events link");
    assert(!src.includes("`${baseAdmin}/tickets`"), "must not have broken /tickets link");
    assert(!src.includes("`${baseAdmin}/attendees`"), "must not have broken /attendees link");
    assert(src.includes("manage-events"), "must link to manage-events");
    assert(src.includes("manage-tickets"), "must link to manage-tickets");
    assert(src.includes("manage-attendees"), "must link to manage-attendees");
    assert(src.includes("manage-check-in"), "must link to manage-check-in");
    assert(src.includes("manage-event-orders"), "must link to manage-event-orders");
  });

  check("All Event & Ticketing admin pages respect global light/dark mode with no local toggles", () => {
    const files = [
      "app/admin/[slug]/manage-events/AdminEventsClient.tsx",
      "app/admin/[slug]/manage-tickets/AdminTicketsClient.tsx",
      "app/admin/[slug]/manage-attendees/AdminAttendeesClient.tsx",
      "app/admin/[slug]/manage-check-in/AdminCheckinClient.tsx",
      "app/admin/[slug]/manage-event-orders/AdminOrdersClient.tsx",
    ];
    for (const f of files) {
      const src = read(f);
      assert(src.includes("dark:bg-slate-950"), `${f} must use global dark:bg-slate-950`);
      assert(!src.includes("setTheme("), `${f} must not have local setTheme`);
    }
  });

  check("Public checkout UI supports promo code validation & Idempotency-Key and cron releases expired orders", () => {
    const validatePromo = read("app/api/events/validate-promo/route.ts");
    assert(validatePromo.includes("validateAndPricePromoCode"), "validate-promo must call validateAndPricePromoCode");
    const checkoutUi = read("app/site/[slug]/events/checkout/[eventId]/EventCheckoutClient.tsx");
    assert(checkoutUi.includes("/api/events/validate-promo"), "EventCheckoutClient must call validate-promo");
    assert(checkoutUi.includes("Idempotency-Key"), "EventCheckoutClient must send Idempotency-Key");
    assert(checkoutUi.includes("promoCode: appliedPromo?.code"), "EventCheckoutClient must send applied promoCode");
    const cronWorker = read("workers/cron-worker.ts");
    assert(cronWorker.includes("releaseExpiredPendingEventPurchases"), "workers/cron-worker.ts must call releaseExpiredPendingEventPurchases");
    assert(cronWorker.includes("cron:event_pending_expiry"), "workers/cron-worker.ts must guard EventPendingExpiry with distributed lock");
    const vercelCfg = fs.existsSync("vercel.json") ? read("vercel.json") : "";
    assert(!vercelCfg.includes("/api/cron/events/reconcile-expired"), "vercel.json must not contain event cron");
  });

  console.log(`\n=== Results: ${passed} passed, 0 failed ===`);
  process.exit(0);
}

run();
