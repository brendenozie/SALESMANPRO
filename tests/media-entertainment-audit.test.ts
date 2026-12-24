import assert from "assert";
import fs from "fs";
import path from "path";
import {
  MEDIA_MODE_PRESETS,
  filterMediaMenuItems,
  resolveMediaProfile,
} from "../lib/media/mediaProfile";
import { evaluateMediaRights } from "../lib/media/rights";

console.log("========================================================");
console.log("  SALESMANPRO MEDIA & ENTERTAINMENT AUDIT TEST SUITE");
console.log("========================================================\n");

// 1. Modular Business Profile Tests
console.log("[TEST 1] Verifying Modular Media Business Profiles...");
{
  const defaultProfile = resolveMediaProfile(null);
  assert.strictEqual(defaultProfile.mode, "HYBRID_STUDIO");
  assert.strictEqual(defaultProfile.enabledModules.videos, true);
  assert.strictEqual(defaultProfile.enabledModules.articles, true);
  assert.strictEqual(defaultProfile.enabledModules.events, true);

  const publisher = resolveMediaProfile({
    mediaProfile: { mode: "PUBLISHER" },
  });
  assert.strictEqual(publisher.mode, "PUBLISHER");
  assert.strictEqual(publisher.enabledModules.articles, true);
  assert.strictEqual(publisher.enabledModules.videos, false);
  assert.strictEqual(publisher.enabledModules.events, false);

  const ott = resolveMediaProfile({
    mediaProfile: {
      mode: "OTT_STREAMING",
      enabledModules: { events: true }, // custom override
    },
  });
  assert.strictEqual(ott.mode, "OTT_STREAMING");
  assert.strictEqual(ott.enabledModules.videos, true);
  assert.strictEqual(ott.enabledModules.articles, false);
  assert.strictEqual(ott.enabledModules.events, true);

  const invalid = resolveMediaProfile({
    mediaProfile: { mode: "NON_EXISTENT_MODE" },
  });
  assert.strictEqual(invalid.mode, "HYBRID_STUDIO");
  assert.strictEqual(Object.keys(MEDIA_MODE_PRESETS).length, 5);
  console.log("  ✓ Modular media profile presets and overrides verified.");
}

// 2. Payment & Paywall Security Verification
console.log("[TEST 2] Verifying Paywall & Payment Verification Hardening...");
{
  const checkoutSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/content/checkout/route.ts"),
    "utf8"
  );
  assert.ok(checkoutSrc.includes("startPurchase"), "checkout/route.ts must buy through lib/media/purchases.ts");
  const purchasesSrc = fs.readFileSync(path.join(process.cwd(), "lib/media/purchases.ts"), "utf8");
  assert.ok(!/TEST_INSTANT/.test(purchasesSrc), "there is no test payment method");
  assert.strictEqual(
    purchasesSrc.split('paymentStatus: "COMPLETED" }').length - 1,
    2,
    "only settlePurchase completes a purchase"
  );

  const viewSrc = fs.readFileSync(
    path.join(process.cwd(), "app/site/[slug]/media/products/[id]/MediaEntertainmentView.tsx"),
    "utf8"
  );
  assert.ok(
    !viewSrc.includes("TEST_INSTANT"),
    "MediaEntertainmentView.tsx must not use TEST_INSTANT"
  );

  const accessSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/content/access/route.ts"),
    "utf8"
  );
  assert.ok(
    !accessSrc.includes('searchParams.get("customerId")'),
    "access/route.ts must not trust unauthenticated customerId query param"
  );

  const streamSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/content/stream/route.ts"),
    "utf8"
  );
  assert.ok(
    !streamSrc.includes('searchParams.get("customerId")'),
    "stream/route.ts must not trust unauthenticated customerId query param"
  );
  assert.ok(streamSrc.includes("checkMediaAccess"), "stream/route.ts must check access before streaming");

  const mpesaCbSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/whatsapp/payments/mpesaCallbackHandler.ts"),
    "utf8"
  );
  assert.ok(
    mpesaCbSrc.includes("prisma.contentAccess.findFirst") && mpesaCbSrc.includes("settlePurchase"),
    "mpesaCallbackHandler.ts must reconcile ContentAccess on STK callback"
  );
  console.log("  ✓ Paywall, stream protection, and M-Pesa callback reconciliation verified.");
}

// 3. Cross-Tenant Isolation & Runtime Bug Fixes Verification
console.log("[TEST 3] Verifying Tenant Isolation & Runtime Bug Fixes...");
{
  const dashApi = fs.readFileSync(
    path.join(process.cwd(), "app/api/admin/dashboard/media/[slug]/route.ts"),
    "utf8"
  );
  assert.ok(
    dashApi.includes("resolveAuthorizedCompany"),
    "dashboard/media/[slug]/route.ts must enforce resolveAuthorizedCompany"
  );

  const analyticsApi = fs.readFileSync(
    path.join(process.cwd(), "app/api/admin/media-analytics/route.ts"),
    "utf8"
  );
  assert.ok(
    !analyticsApi.includes("m.date.toISOString()"),
    "media-analytics/route.ts must not call .toISOString() on string date"
  );
  assert.ok(
    !analyticsApi.includes("[65, 25, 8, 2]"),
    "media-analytics/route.ts must not return hardcoded mock device breakdown"
  );

  const scheduleClient = fs.readFileSync(
    path.join(process.cwd(), "app/admin/[slug]/media-schedule/ScheduleClient.tsx"),
    "utf8"
  );
  assert.ok(
    scheduleClient.includes("content?.items"),
    "ScheduleClient.tsx must unwrap paginated items from /api/admin/content"
  );

  const usersById = fs.readFileSync(
    path.join(process.cwd(), "app/api/admin/users/[id]/route.ts"),
    "utf8"
  );
  assert.ok(
    usersById.includes("where: { id, companyId }"),
    "users/[id]/route.ts must enforce tenant ownership"
  );

  console.log("  ✓ Tenant isolation and runtime bug fixes verified.");
}

// 4. Digital Rights & Licensing Enforcement Tests
console.log("[TEST 4] Verifying Digital Rights & Licensing Evaluation...");
{
  const now = new Date("2026-11-17T12:00:00Z");

  const active = evaluateMediaRights(
    {
      rights: {
        rightsHolder: "Solaris Studios",
        licenseType: "EXCLUSIVE",
        territory: "KE",
        startsAt: "2026-01-01T00:00:00Z",
        expiresAt: "2027-01-01T00:00:00Z",
        takedownStatus: "NONE",
      },
    },
    now
  );
  assert.strictEqual(active.allowed, true);
  assert.strictEqual(active.status, "ACTIVE");

  const expired = evaluateMediaRights(
    { rights: { expiresAt: "2026-10-01T00:00:00Z" } },
    now
  );
  assert.strictEqual(expired.allowed, false);
  assert.strictEqual(expired.status, "EXPIRED");

  const notYet = evaluateMediaRights(
    { rights: { startsAt: "2026-12-01T00:00:00Z" } },
    now
  );
  assert.strictEqual(notYet.allowed, false);
  assert.strictEqual(notYet.status, "NOT_YET_VALID");

  const takedown = evaluateMediaRights(
    { rights: { takedownStatus: "TAKEDOWN_ACTIVE", takedownReason: "DMCA" } },
    now
  );
  assert.strictEqual(takedown.allowed, false);
  assert.strictEqual(takedown.status, "TAKEDOWN");

  const streamSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/content/stream/route.ts"),
    "utf8"
  );
  assert.ok(streamSrc.includes("checkMediaAccess"));

  const accessSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/content/access/route.ts"),
    "utf8"
  );
  assert.ok(accessSrc.includes("checkMediaAccess"));
  const rulesSrc = ["access.ts", "catalogue.ts"].map((f) => fs.readFileSync(path.join(process.cwd(), "lib/media", f), "utf8")).join("");
  assert.ok(rulesSrc.includes("evaluateMediaRights"));
  assert.ok(rulesSrc.includes("hasActiveMediaSubscription"));
  console.log("  ✓ Digital rights evaluation and subscription checks verified.");
}

// 5. Admin Sidebar Module Filtering Tests
console.log("[TEST 5] Verifying Admin Sidebar Module Filtering...");
{
  const sampleMenu = [
    { label: "Dashboard", href: "/admin/demo" },
    { label: "Gallery Management", href: "/admin/demo/media-gallery" },
    { label: "Video Management", href: "/admin/demo/media-videos" },
    { label: "Blogs", href: "/admin/demo/blogs" },
    { label: "Sponsors & Partnerships", href: "/admin/demo/media-sponsors" },
    { label: "AI Media Studio", subItems: [{ href: "/admin/demo/ai-images" }] },
  ];

  const publisherFiltered = filterMediaMenuItems(
    sampleMenu,
    resolveMediaProfile({ mediaProfile: { mode: "PUBLISHER" } })
  );
  assert.ok(!publisherFiltered.some((m) => m.label === "Video Management"));
  assert.ok(publisherFiltered.some((m) => m.label === "Blogs"));

  const ottFiltered = filterMediaMenuItems(
    sampleMenu,
    resolveMediaProfile({ mediaProfile: { mode: "OTT_STREAMING" } })
  );
  assert.ok(ottFiltered.some((m) => m.label === "Video Management"));
  assert.ok(!ottFiltered.some((m) => m.label === "Blogs"));
  assert.ok(!ottFiltered.some((m) => m.label === "Gallery Management"));

  const adminLayoutSrc = fs.readFileSync(
    path.join(process.cwd(), "components/AdminLayout.tsx"),
    "utf8"
  );
  assert.ok(adminLayoutSrc.includes("filterMediaMenuItems"));
  console.log("  ✓ Admin sidebar module filtering verified.");
}

console.log("\n========================================================");
console.log("  ALL MEDIA & ENTERTAINMENT AUDIT CHECKS PASSED! ✓");
console.log("========================================================");
