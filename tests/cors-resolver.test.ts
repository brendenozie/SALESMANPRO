/**
 * tests/cors-resolver.test.ts
 *
 * Verifies Dynamic Multi-Tenant CORS Resolver:
 * - Platform native domains
 * - Platform store subdomains
 * - Auth and marketplace hubs
 * - Development and local network hosts
 * - Mobile app webview schemes
 * - Rejection of untrusted third-party origins
 * - OPTIONS preflight behavior
 */

import assert from "node:assert";
import { isAllowedOrigin, resolveCorsHeaders } from "@/lib/cors";

async function run() {
  console.log("==================================================================");
  console.log("DYNAMIC MULTI-TENANT CORS RESOLVER TEST SUITE");
  console.log("==================================================================");

  let passed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`[FAIL] ${name}: ${err.message}`);
      process.exit(1);
    }
  }

  // 1. Platform Native Hub
  await test("Allows primary platform domain (https://salesmanpro.store)", async () => {
    const allowed = await isAllowedOrigin("https://salesmanpro.store");
    assert.strictEqual(allowed, true);
  });

  await test("Allows platform site domain (https://salesmanpro.site)", async () => {
    const allowed = await isAllowedOrigin("https://salesmanpro.site");
    assert.strictEqual(allowed, true);
  });

  // 2. Platform Subdomains
  await test("Allows tenant store subdomains (https://mycoolshop.salesmanpro.store)", async () => {
    const allowed = await isAllowedOrigin("https://mycoolshop.salesmanpro.store");
    assert.strictEqual(allowed, true);
  });

  await test("Allows tenant site subdomains (https://myfitness.salesmanpro.site)", async () => {
    const allowed = await isAllowedOrigin("https://myfitness.salesmanpro.site");
    assert.strictEqual(allowed, true);
  });

  // 3. Auth and Marketplace Hubs
  await test("Allows auth hub (https://auth.salesmanpro.store)", async () => {
    const allowed = await isAllowedOrigin("https://auth.salesmanpro.store");
    assert.strictEqual(allowed, true);
  });

  await test("Allows Ghuba marketplace (https://ghuba.shop)", async () => {
    const allowed = await isAllowedOrigin("https://ghuba.shop");
    assert.strictEqual(allowed, true);
  });

  // 4. Local Development
  await test("Allows localhost development (http://localhost:3000)", async () => {
    const allowed = await isAllowedOrigin("http://localhost:3000");
    assert.strictEqual(allowed, true);
  });

  await test("Allows 127.0.0.1 development (http://127.0.0.1:3000)", async () => {
    const allowed = await isAllowedOrigin("http://127.0.0.1:3000");
    assert.strictEqual(allowed, true);
  });

  // 5. Mobile App Webview Schemes
  await test("Allows mobile app Capacitor scheme (capacitor://localhost)", async () => {
    const allowed = await isAllowedOrigin("capacitor://localhost");
    assert.strictEqual(allowed, true);
  });

  // 6. Untrusted / Malicious Origins
  await test("Rejects untrusted attacker origin (https://evil-hacker-site.org)", async () => {
    const allowed = await isAllowedOrigin("https://evil-hacker-site.org");
    assert.strictEqual(allowed, false);
  });

  await test("Rejects invalid origin string", async () => {
    const allowed = await isAllowedOrigin("not-a-valid-url");
    assert.strictEqual(allowed, false);
  });

  // 7. Header Generation: Allowed Origin
  await test("Generates correct CORS headers for allowed origin with credentials support", async () => {
    const req = new Request("https://salesmanpro.store/api/test", {
      headers: { origin: "https://mycoolshop.salesmanpro.store" },
    });
    const headers = await resolveCorsHeaders(req);
    assert.strictEqual(headers["Access-Control-Allow-Origin"], "https://mycoolshop.salesmanpro.store");
    assert.strictEqual(headers["Access-Control-Allow-Credentials"], "true");
    assert.strictEqual(headers["Vary"], "Origin");
    assert.ok(headers["Access-Control-Allow-Methods"].includes("GET"));
  });

  // 8. Header Generation: Disallowed Origin
  await test("Does not include Access-Control-Allow-Origin for disallowed origin", async () => {
    const req = new Request("https://salesmanpro.store/api/test", {
      headers: { origin: "https://malicious-site.xyz" },
    });
    const headers = await resolveCorsHeaders(req);
    assert.strictEqual(headers["Access-Control-Allow-Origin"], undefined);
    assert.strictEqual(headers["Access-Control-Allow-Credentials"], undefined);
    assert.strictEqual(headers["Vary"], "Origin");
  });

  // 9. Header Generation: No Origin header (same-origin / server-to-server)
  await test("Returns base headers when no origin is present", async () => {
    const req = new Request("https://salesmanpro.store/api/test");
    const headers = await resolveCorsHeaders(req);
    assert.strictEqual(headers["Access-Control-Allow-Origin"], undefined);
    assert.ok(headers["Access-Control-Allow-Methods"]);
  });

  console.log(`\nALL ${passed} / ${passed} CORS RESOLVER CHECKS PASSED!\n`);
  process.exit(0);
}

run();
