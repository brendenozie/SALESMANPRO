/**
 * tests/content-platform-e2e.test.ts
 * Comprehensive verification suite for SalesmanPro Content & Digital Publishing Platform.
 */
import assert from "assert";
import {
  hasEditorialPermission,
  canMutateArticle,
  canDeleteArticle,
} from "../lib/blog/permissions";
import { VALID_TRANSITIONS } from "../lib/blog/lifecycle";
import { computeReadingMetrics, slugifyTitle } from "../lib/blog/contentService";
import { generateStructuredData } from "../lib/seo/structured-data";
import { socialPlatformRegistry } from "../lib/social/adapters";
import { PLATFORM_LIMITS } from "../lib/social/types";

console.log("===============================================================");
console.log("  SALESMANPRO CONTENT PLATFORM E2E VERIFICATION SUITE          ");
console.log("===============================================================");

// 1. Granular Editorial RBAC Tests
console.log("1. Testing Editorial RBAC & Role Boundaries...");
assert.strictEqual(hasEditorialPermission("WRITER", "CREATE_CONTENT"), true);
assert.strictEqual(hasEditorialPermission("WRITER", "SUBMIT_REVIEW"), true);
assert.strictEqual(hasEditorialPermission("WRITER", "PUBLISH_ARTICLE"), false, "Writer must not publish");
assert.strictEqual(hasEditorialPermission("WRITER", "APPROVE_ARTICLE"), false, "Writer must not approve");
assert.strictEqual(hasEditorialPermission("WRITER", "DELETE_ANY"), false, "Writer must not delete others");
assert.strictEqual(hasEditorialPermission("EDITOR", "APPROVE_ARTICLE"), true);
assert.strictEqual(hasEditorialPermission("EDITOR", "REQUEST_REVISION"), true);
assert.strictEqual(hasEditorialPermission("EDITOR", "PUBLISH_ARTICLE"), false, "Editor approves; manager/admin publishes");
assert.strictEqual(hasEditorialPermission("EDITORIAL_MANAGER", "PUBLISH_ARTICLE"), true);
assert.strictEqual(hasEditorialPermission("ADMIN", "PUBLISH_ARTICLE"), true);
assert.strictEqual(hasEditorialPermission("MODERATOR", "MODERATE_COMMENTS"), true);
assert.strictEqual(hasEditorialPermission("MODERATOR", "PUBLISH_ARTICLE"), false);
assert.strictEqual(hasEditorialPermission("ANALYST", "VIEW_ANALYTICS"), true);
assert.strictEqual(hasEditorialPermission("ANALYST", "CREATE_CONTENT"), false);

assert.strictEqual(
  canMutateArticle({ role: "WRITER", userId: "u1", articleAuthorId: "u1" }),
  true,
  "Writer can edit own article"
);
assert.strictEqual(
  canMutateArticle({ role: "WRITER", userId: "u1", articleAuthorId: "u2", articleAssignedToId: "u2" }),
  false,
  "Writer cannot edit unassigned article of another author"
);
assert.strictEqual(
  canMutateArticle({ role: "WRITER", userId: "u1", articleAuthorId: "u2", articleAssignedToId: "u1" }),
  true,
  "Writer can edit article assigned to them"
);
assert.strictEqual(
  canDeleteArticle({ role: "WRITER", userId: "u1", articleAuthorId: "u2" }),
  false,
  "Writer cannot delete another author's article"
);
console.log("   PASS: Editorial RBAC verified.");

// 2. Publishing State Machine Tests
console.log("2. Testing Publishing Lifecycle State Machine...");
assert.ok(VALID_TRANSITIONS.IDEA.includes("ASSIGNED"));
assert.ok(VALID_TRANSITIONS.ASSIGNED.includes("DRAFT"));
assert.ok(VALID_TRANSITIONS.DRAFT.includes("SUBMITTED"));
assert.ok(VALID_TRANSITIONS.SUBMITTED.includes("UNDER_REVIEW"));
assert.ok(VALID_TRANSITIONS.UNDER_REVIEW.includes("REVISION_REQUESTED"));
assert.ok(VALID_TRANSITIONS.REVISION_REQUESTED.includes("SUBMITTED"));
assert.ok(VALID_TRANSITIONS.UNDER_REVIEW.includes("APPROVED"));
assert.ok(VALID_TRANSITIONS.APPROVED.includes("SCHEDULED"));
assert.ok(VALID_TRANSITIONS.SCHEDULED.includes("PUBLISHED"));
assert.ok(VALID_TRANSITIONS.PUBLISHED.includes("UPDATED"));
assert.ok(VALID_TRANSITIONS.PUBLISHED.includes("ARCHIVED"));
assert.strictEqual(VALID_TRANSITIONS.IDEA.includes("PUBLISHED"), false, "IDEA cannot jump directly to PUBLISHED");
console.log("   PASS: Publishing state machine verified.");

// 3. Content Reading Metrics & Slugification
console.log("3. Testing Reading Metrics & Slugification...");
const sampleHtml = "<h2>Intro</h2><p>" + Array(450).fill("word").join(" ") + "</p>";
const metrics = computeReadingMetrics(sampleHtml);
assert.strictEqual(metrics.wordCount, 451);
assert.strictEqual(metrics.readingTimeMinutes, 3);
assert.strictEqual(slugifyTitle("  Hello, World! 2026 -- Guide "), "hello-world-2026-guide");
console.log("   PASS: Reading metrics & slugification verified.");

// 4. SEO Structured Data (BlogPosting & NewsArticle)
console.log("4. Testing Article & NewsArticle JSON-LD Generation...");
const articleSchemas = generateStructuredData(
  {
    siteType: "TENANT_STORE",
    pageType: "ARTICLE",
    currentPath: "/blog/listings/hello-world",
    tenant: { id: "c1", name: "Acme Store", slug: "acme" },
    entity: {
      title: "Hello World",
      excerpt: "Summary",
      articleType: "ARTICLE",
      publishedAt: new Date("2026-01-01T00:00:00Z"),
      author: { name: "Jane Doe" },
    },
  },
  "https://acme.salesmanpro.store/blog/listings/hello-world"
);
const blogPosting = articleSchemas.find((s) => s["@type"] === "BlogPosting");
assert.ok(blogPosting, "BlogPosting JSON-LD must be generated");
assert.strictEqual(blogPosting?.headline, "Hello World");
assert.strictEqual(blogPosting?.author?.name, "Jane Doe");

const newsSchemas = generateStructuredData(
  {
    siteType: "TENANT_STORE",
    pageType: "ARTICLE",
    tenant: { id: "c1", name: "Acme Store", slug: "acme" },
    entity: { title: "Breaking Release", articleType: "NEWS" },
  },
  "https://acme.salesmanpro.store/blog/listings/breaking"
);
assert.ok(newsSchemas.some((s) => s["@type"] === "NewsArticle"), "NewsArticle JSON-LD must be generated for NEWS");
console.log("   PASS: Article & NewsArticle JSON-LD verified.");

// 5. Multi-Platform Social Distribution Registry
console.log("5. Testing Expanded Social Distribution Registry (7 platforms)...");
const platforms = socialPlatformRegistry.getAvailablePlatforms();
for (const p of ["FACEBOOK", "INSTAGRAM", "TIKTOK", "YOUTUBE", "LINKEDIN", "X", "WHATSAPP"] as const) {
  assert.ok(platforms.includes(p), `Missing social adapter for ${p}`);
  assert.ok((PLATFORM_LIMITS as any)[p], `Missing PLATFORM_LIMITS for ${p}`);
}
console.log("   PASS: All 7 social platforms registered and configured.");

console.log("===============================================================");
console.log("  ALL CONTENT PLATFORM E2E VERIFICATION TESTS PASSED!          ");
console.log("===============================================================");
process.exit(0);
