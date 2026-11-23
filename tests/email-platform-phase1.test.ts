/**
 * tests/email-platform-phase1.test.ts
 *
 * Phase 1 Stabilization & Worker Spine Verification Suite.
 * Verifies encryption, DNS-safe SSRF protection, SMTP pool caching,
 * Resend/SendGrid attachment/CC/BCC/header serialization, defensive env parsing,
 * RBAC enforcement, broken route fixes, and worker registration.
 */

import assert from "assert";
import fs from "fs";
import path from "path";
import {
  encryptEmailSecret,
  decryptEmailSecret,
  validateSmtpHost,
  validateSmtpHostWithDns,
  isPrivateOrReservedIp,
} from "../lib/email/security";
import {
  sanitizeEnvEmail,
  getActivePlatformGatewaySummary,
} from "../lib/email/contextResolver";
import {
  SmtpProvider,
  getSmtpPoolCacheSize,
  closeAllSmtpPools,
} from "../lib/email/providers/SmtpProvider";
import { ResendProvider } from "../lib/email/providers/ResendProvider";
import { SendGridProvider } from "../lib/email/providers/SendGridProvider";
import { EmailService } from "../lib/email/emailService";

const ROOT = path.resolve(__dirname, "..");

async function runTests() {
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ❌ ${name}\n     ${err?.message || err}`);
      failed++;
    }
  }

  console.log("\n🧪 SalesmanPro Email Platform — Phase 1 Verification Suite\n");

  // 1. Encryption & Decryption
  await test("AES-256-GCM encrypt/decrypt round-trip succeeds", () => {
    const plain = "super-secret-smtp-pass-!@#123";
    const enc = encryptEmailSecret(plain);
    assert.ok(enc.value && enc.iv && enc.tag);
    assert.notStrictEqual(enc.value, plain);
    const dec = decryptEmailSecret(enc);
    assert.strictEqual(dec, plain);
  });

  // 2. IPv4/IPv6 SSRF Blocklist
  await test("SSRF guard blocks loopback, private, metadata, CGNAT, and IPv6 local IPs", () => {
    const blockedIps = [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.5.10",
      "192.168.1.50",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fe80::1",
      "fc00::1",
      "::ffff:127.0.0.1",
    ];
    for (const ip of blockedIps) {
      assert.strictEqual(isPrivateOrReservedIp(ip).blocked, true, `Expected ${ip} to be blocked`);
    }
    assert.strictEqual(isPrivateOrReservedIp("8.8.8.8").blocked, false);
    assert.strictEqual(validateSmtpHost("localhost").valid, false);
    assert.strictEqual(validateSmtpHost("metadata.google.internal").valid, false);
    assert.strictEqual(validateSmtpHost("db.internal").valid, false);
    assert.strictEqual(validateSmtpHost("smtp.gmail.com").valid, true);
  });

  await test("DNS-safe SSRF guard rejects unresolvable or local hosts", async () => {
    const localRes = await validateSmtpHostWithDns("127.0.0.1");
    assert.strictEqual(localRes.valid, false);
    const invalidRes = await validateSmtpHostWithDns("nonexistent.invalid.domain.local");
    assert.strictEqual(invalidRes.valid, false);
  });

  // 3. Defensive env email sanitization (fixes GHUBA_FROM_EMAIL="#..." bug)
  await test("sanitizeEnvEmail strips inline # comments and quotes safely", () => {
    assert.strictEqual(
      sanitizeEnvEmail('"tulivuapps@gmail.com#no-reply@ghuba.shop"', "fallback@ghuba.shop"),
      "tulivuapps@gmail.com"
    );
    assert.strictEqual(
      sanitizeEnvEmail("no-reply@salesmanpro.store # primary", "fallback@salesmanpro.store"),
      "no-reply@salesmanpro.store"
    );
    assert.strictEqual(
      sanitizeEnvEmail("invalid-no-at-sign", "fallback@salesmanpro.store"),
      "fallback@salesmanpro.store"
    );
    const summary = getActivePlatformGatewaySummary();
    assert.ok(summary.fromEmail.includes("@") && !summary.fromEmail.includes("#"));
    assert.ok(summary.ghubaFromEmail.includes("@") && !summary.ghubaFromEmail.includes("#"));
  });

  // 4. SmtpProvider Pool Caching
  await test("SmtpProvider reuses pooled transporter for identical configs", () => {
    closeAllSmtpPools();
    new SmtpProvider({ host: "smtp.example.com", port: 587, username: "a@example.com", password: "pw1" });
    new SmtpProvider({ host: "smtp.example.com", port: 587, username: "a@example.com", password: "pw1" });
    assert.strictEqual(getSmtpPoolCacheSize(), 1, "Identical SMTP configs must reuse 1 cached pool");
    new SmtpProvider({ host: "smtp.example.com", port: 587, username: "b@example.com", password: "pw2" });
    assert.strictEqual(getSmtpPoolCacheSize(), 2, "Different credentials must use separate pool");
    closeAllSmtpPools();
    assert.strictEqual(getSmtpPoolCacheSize(), 0);
  });

  // 5. ResendProvider & SendGridProvider attachment/CC/BCC/headers serialization
  await test("ResendProvider serializes cc, bcc, headers, and base64 attachments", async () => {
    let capturedBody: any = null;
    const origFetch = global.fetch;
    (global as any).fetch = async (_url: string, init: any) => {
      capturedBody = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ id: "re_test_123" }) };
    };
    try {
      const provider = new ResendProvider("re_test_key");
      const res = await provider.send({
        to: "customer@example.com",
        cc: "sales@example.com",
        bcc: ["audit@example.com"],
        subject: "Invoice #101",
        html: "<p>Attached</p>",
        sender: { fromName: "Acme", fromEmail: "billing@acme.co.ke" },
        headers: { "In-Reply-To": "<msg-1@acme.co.ke>" },
        attachments: [{ filename: "inv.pdf", content: Buffer.from("PDFDATA"), contentType: "application/pdf" }],
      });
      assert.strictEqual(res.success, true);
      assert.deepStrictEqual(capturedBody.cc, ["sales@example.com"]);
      assert.deepStrictEqual(capturedBody.bcc, ["audit@example.com"]);
      assert.strictEqual(capturedBody.headers["In-Reply-To"], "<msg-1@acme.co.ke>");
      assert.strictEqual(capturedBody.attachments[0].filename, "inv.pdf");
      assert.strictEqual(capturedBody.attachments[0].content, Buffer.from("PDFDATA").toString("base64"));
    } finally {
      global.fetch = origFetch;
    }
  });

  await test("SendGridProvider serializes cc, bcc, headers, and base64 attachments", async () => {
    let capturedBody: any = null;
    const origFetch = global.fetch;
    (global as any).fetch = async (_url: string, init: any) => {
      capturedBody = JSON.parse(init.body);
      return { ok: true, status: 202, headers: { get: () => "sg_msg_123" }, json: async () => ({}) };
    };
    try {
      const provider = new SendGridProvider("SG.test_key");
      const res = await provider.send({
        to: "customer@example.com",
        cc: "sales@example.com",
        subject: "Invoice #102",
        html: "<p>Attached</p>",
        sender: { fromName: "Acme", fromEmail: "billing@acme.co.ke" },
        headers: { References: "<msg-1@acme.co.ke>" },
        attachments: [{ filename: "inv.pdf", content: "PDFTEXT", contentType: "application/pdf" }],
      });
      assert.strictEqual(res.success, true);
      assert.strictEqual(capturedBody.personalizations[0].cc[0].email, "sales@example.com");
      assert.strictEqual(capturedBody.headers.References, "<msg-1@acme.co.ke>");
      assert.strictEqual(capturedBody.attachments[0].filename, "inv.pdf");
      assert.strictEqual(capturedBody.attachments[0].content, Buffer.from("PDFTEXT", "utf8").toString("base64"));
    } finally {
      global.fetch = origFetch;
    }
  });

  // 6. EmailService.verifyConfiguration exists
  await test("EmailService.verifyConfiguration is implemented as a static method", () => {
    assert.strictEqual(typeof EmailService.verifyConfiguration, "function");
    assert.strictEqual(typeof EmailService.sendTestEmail, "function");
  });

  // 7. Static security & wiring assertions
  await test("Broken APIs fixed, RBAC enforced, worker registered, hardcoded Gmail removed", () => {
    const logsRoute = fs.readFileSync(path.join(ROOT, "app/api/admin/email/logs/route.ts"), "utf8");
    assert.ok(!logsRoute.includes("emailDispatchLog"), "Must not query non-existent emailDispatchLog");
    assert.ok(logsRoute.includes("prisma.emailDeliveryLog"), "Must query prisma.emailDeliveryLog");
    assert.ok(logsRoute.includes('allowedRoles: ["ADMIN", "SUPER_ADMIN"]'), "Logs route must enforce RBAC");

    const testRoute = fs.readFileSync(path.join(ROOT, "app/api/admin/email/test/route.ts"), "utf8");
    assert.ok(testRoute.includes("EmailService.sendTestEmail"), "Test route must use EmailService.sendTestEmail");
    assert.ok(testRoute.includes('allowedRoles: ["ADMIN", "SUPER_ADMIN"]'), "Test route must enforce RBAC");

    const settingsRoute = fs.readFileSync(path.join(ROOT, "app/api/admin/email/settings/route.ts"), "utf8");
    assert.ok(settingsRoute.includes("validateSmtpHostWithDns"), "Settings route must run DNS-safe SSRF check");
    assert.ok(settingsRoute.includes("export const DELETE"), "Settings route must support DELETE disconnect");
    assert.ok(settingsRoute.includes('allowedRoles: ["ADMIN", "SUPER_ADMIN"]'), "Settings route must enforce RBAC");

    const broadcastRoute = fs.readFileSync(path.join(ROOT, "app/api/admin/marketing/email/broadcast/route.ts"), "utf8");
    assert.ok(broadcastRoute.includes('allowedRoles: ["ADMIN", "SUPER_ADMIN"]'), "Broadcast route must enforce RBAC");

    const postEmailRoute = fs.readFileSync(path.join(ROOT, "app/api/post-email/route.ts"), "utf8");
    assert.ok(!postEmailRoute.includes("recipient: email,"), "post-email must not relay to arbitrary user-supplied recipient");
    assert.ok(postEmailRoute.includes("platformInbox"), "post-email must route to platformInbox");

    const ecosystem = fs.readFileSync(path.join(ROOT, "deploy/ecosystem.config.js"), "utf8");
    assert.ok(ecosystem.includes("name: 'email-worker'"), "ecosystem.config.js must register email-worker");
    assert.ok(fs.existsSync(path.join(ROOT, "workers/email-worker.ts")), "workers/email-worker.ts must exist");

    const superAdminUi = fs.readFileSync(path.join(ROOT, "app/super-admin/email/SuperAdminEmailClient.tsx"), "utf8");
    assert.ok(!superAdminUi.includes("tulivuapps@gmail.com"), "SuperAdminEmailClient must not hardcode tulivuapps@gmail.com");
  });

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
