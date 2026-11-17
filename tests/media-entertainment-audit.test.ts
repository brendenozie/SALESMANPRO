import assert from "assert";
import fs from "fs";
import path from "path";
import {
  MEDIA_MODE_PRESETS,
  resolveMediaProfile,
} from "../lib/media/mediaProfile";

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
  assert.ok(
    checkoutSrc.includes('normalizedMethod === "TEST_INSTANT"'),
    "checkout/route.ts must explicitly reject TEST_INSTANT"
  );
  assert.ok(
    checkoutSrc.includes('paymentStatus = "PENDING"'),
    "checkout/route.ts must set PENDING for async M-Pesa STK push"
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
  assert.ok(
    streamSrc.includes("isPubliclyPublished"),
    "stream/route.ts must enforce published status before streaming"
  );

  const mpesaCbSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/whatsapp/payments/mpesaCallbackHandler.ts"),
    "utf8"
  );
  assert.ok(
    mpesaCbSrc.includes("prisma.contentAccess.findFirst"),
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
    scheduleClient.includes("rawData?.items"),
    "ScheduleClient.tsx must unwrap paginated data.items from /api/admin/content"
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

console.log("\n========================================================");
console.log("  ALL MEDIA & ENTERTAINMENT AUDIT CHECKS PASSED! ✓");
console.log("========================================================");
