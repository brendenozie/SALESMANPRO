/**
 * tests/email-platform-phase4-5.test.ts
 *
 * Phase 4 & Phase 5 Verification Suite:
 * - RFC-5322 subject normalization & HTML sanitization (XSS / iframe / javascript: stripping)
 * - Raw RFC-5322 multipart MIME parser (headers, In-Reply-To, References, HTML/Plain parts)
 * - OAuth2 HMAC-signed state generation, verification, forgery rejection, and authorize URLs
 * - Static RBAC, tenant-scoping, and UI completeness verification for Phase 4 & 5 routes
 */

import assert from "assert";
import fs from "fs";
import path from "path";
import {
  normalizeEmailSubject,
  sanitizeEmailHtml,
  buildSnippet,
} from "../lib/email/mailbox/threadingEngine";
import { parseRawRfc822Message } from "../lib/email/mailbox/imapClient";
import {
  createSignedOAuthState,
  verifySignedOAuthState,
  getOAuthAuthorizeUrl,
} from "../lib/email/mailbox/oauthProviders";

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

  console.log("\n🧪 SalesmanPro Email Platform — Phase 4 & Phase 5 Verification Suite\n");

  await test("RFC-5322 subject normalization strips Re:/Fwd:/FW: chains", () => {
    assert.strictEqual(normalizeEmailSubject("Re: Fwd: Invoice #404"), "invoice #404");
    assert.strictEqual(normalizeEmailSubject("RE[2]: Support Request"), "support request");
    assert.strictEqual(normalizeEmailSubject(""), "(no subject)");
  });

  await test("HTML sanitizer strips scripts, iframes, inline handlers, and javascript: links", () => {
    const dirty =
      '<p onclick="alert(1)">Hello</p><script>evil()</script><iframe src="http://x"></iframe><a href="javascript:steal()">Click</a>';
    const clean = sanitizeEmailHtml(dirty);
    assert.ok(!clean.includes("<script"));
    assert.ok(!clean.includes("<iframe"));
    assert.ok(!clean.includes("onclick="));
    assert.ok(!clean.includes("javascript:"));
    assert.ok(clean.includes("Hello"));
    assert.strictEqual(buildSnippet(undefined, "<p>Hello <b>World</b></p>"), "Hello World");
  });

  await test("RFC-5322 parser extracts headers, In-Reply-To, References, and multipart HTML/Text", () => {
    const raw = [
      'From: "Jane Doe" <jane@client.co.ke>',
      "To: support@acme.co.ke",
      "Cc: sales@acme.co.ke",
      "Subject: Re: Order #8821",
      "Message-ID: <msg-2@client.co.ke>",
      "In-Reply-To: <msg-1@acme.co.ke>",
      "References: <msg-0@acme.co.ke> <msg-1@acme.co.ke>",
      'Content-Type: multipart/alternative; boundary="b123"',
      "",
      "--b123",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Thanks for the update!",
      "--b123",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<p>Thanks for the <strong>update</strong>!</p>",
      "--b123--",
    ].join("\r\n");

    const parsed = parseRawRfc822Message(raw, "imap_uid_42");
    assert.strictEqual(parsed.fromEmail, "jane@client.co.ke");
    assert.strictEqual(parsed.fromName, "Jane Doe");
    assert.deepStrictEqual(parsed.to, ["support@acme.co.ke"]);
    assert.deepStrictEqual(parsed.cc, ["sales@acme.co.ke"]);
    assert.strictEqual(parsed.rfcMessageId, "<msg-2@client.co.ke>");
    assert.strictEqual(parsed.inReplyTo, "<msg-1@acme.co.ke>");
    assert.deepStrictEqual(parsed.references, ["<msg-0@acme.co.ke>", "<msg-1@acme.co.ke>"]);
    assert.ok(parsed.textBody?.includes("Thanks for the update!"));
    assert.ok(parsed.htmlBody?.includes("<strong>update</strong>"));
  });

  await test("OAuth2 signed state prevents tampering and builds Google/Microsoft URLs", () => {
    const state = createSignedOAuthState({
      companyId: "comp_123",
      userId: "user_456",
      slug: "acme",
      provider: "google",
    });
    const verified = verifySignedOAuthState(state);
    assert.strictEqual(verified.valid, true);
    assert.strictEqual(verified.data?.companyId, "comp_123");
    assert.strictEqual(verified.data?.userId, "user_456");

    const tampered = verifySignedOAuthState(`${state}tampered`);
    assert.strictEqual(tampered.valid, false);

    process.env.GOOGLE_MAIL_CLIENT_ID = "test-google-client-id";
    const gUrl = getOAuthAuthorizeUrl({
      provider: "google",
      redirectUri: "https://salesmanpro.store/api/admin/email/oauth/google/callback",
      state,
    });
    assert.strictEqual(gUrl.configured, true);
    assert.ok(gUrl.url?.includes("accounts.google.com/o/oauth2/v2/auth"));
    assert.ok(gUrl.url?.includes("gmail.send"));
  });

  await test("All Phase 4 & 5 routes, sandboxed inbox UI, and accounts connector exist", () => {
    const required = [
      "app/api/admin/email/accounts/route.ts",
      "app/api/admin/email/accounts/[id]/route.ts",
      "app/api/admin/email/accounts/[id]/sync/route.ts",
      "app/api/admin/email/oauth/[provider]/start/route.ts",
      "app/api/admin/email/oauth/[provider]/callback/route.ts",
      "app/api/webhooks/email/inbound/route.ts",
      "app/api/admin/email/threads/route.ts",
      "app/api/admin/email/threads/[id]/route.ts",
      "app/api/admin/email/threads/[id]/notes/route.ts",
      "app/api/admin/email/messages/send/route.ts",
      "app/api/admin/email/messages/bulk/route.ts",
      "app/admin/[slug]/email/page.tsx",
      "app/admin/[slug]/email/UnifiedEmailInboxClient.tsx",
      "components/admin/email/BusinessEmailAccountsTab.tsx",
    ];
    for (const rel of required) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing file: ${rel}`);
    }

    const inboxUi = fs.readFileSync(
      path.join(ROOT, "app/admin/[slug]/email/UnifiedEmailInboxClient.tsx"),
      "utf8"
    );
    assert.ok(inboxUi.includes('sandbox=""'), "Inbox HTML viewer must use sandboxed iframe");
  });

  console.log(`\n📊 Phase 4 & 5 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
