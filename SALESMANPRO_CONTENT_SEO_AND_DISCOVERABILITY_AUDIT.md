# SALESMANPRO CONTENT SEO AND DISCOVERABILITY AUDIT
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
SalesmanPro's core SEO engine (`lib/seo/seo-service.ts`, `lib/seo/structured-data.ts`, `lib/seo/canonical-builder.ts`, `app/robots.ts`, `app/sitemap.ts`) is well-architected and passes its unit suite (`npm run test:seo`: 6/6 passed). Multi-tenant canonical isolation, `BlogPosting`/`NewsArticle` JSON-LD, and AI crawler directives in `robots.ts` are strong. However, **three `/api/seo/*` routes pass the wrong argument type to `notifySearchEnginesOfUpdate` (causing a runtime `TypeError`), `/api/seo/settings` and `/api/seo/health` lack proper auth/tenant ownership checks, the public blog listings index page has no `generateMetadata`, and `sitemap.ts` omits `/blog` and `WebsitePage` routes**.

---

## 2. Capability Matrix

| Capability | Status | Evidence |
|---|---|---|
| Dynamic `robots.txt` (Multi-host, AI Crawlers, `/site/` Disallow) | **Implemented** | `app/robots.ts:8-95` |
| Dynamic `sitemap.xml` (Ghuba, Tenant Storefronts, Platform) | **Implemented (incomplete)** | `app/sitemap.ts:23-269` (includes tenant `Blog` posts, omits `/blog` index & `WebsitePage` routes) |
| Canonical URL Isolation (`custom domain` / `*.salesmanpro.store`) | **Implemented & Tested** | `lib/seo/canonical-builder.ts:35-165` (`test:seo` 6/6 passed) |
| Article `generateMetadata` & `BlogPosting`/`NewsArticle` JSON-LD | **Implemented** | `app/site/[slug]/blog/listings/[id]/page.tsx:61-143`; `lib/seo/structured-data.ts:358-385` |
| Blog Listings Index `generateMetadata` & JSON-LD | **Missing** | `app/site/[slug]/blog/listings/page.tsx:1-96` |
| Search Engine Ping (`notifySearchEnginesOfUpdate`) | **Broken (Runtime TypeError)** | `lib/seo/update-notifier.ts:21-24` expects `string[]`, callers pass `{ url, siteType }` object |
| SEO API Auth & Tenant Isolation | **Broken / Missing** | `app/api/seo/settings` `GET`/`POST`, `/api/seo/health`, `/api/seo/ping` |
| Admin SEO Strategy Tab (`SeoStrategyTab.tsx`) | **Implemented** | `app/admin/[slug]/settings/components/SeoStrategyTab.tsx:23-389` |

---

## 3. Detailed Findings

### SEO-001 — `notifySearchEnginesOfUpdate` Runtime `TypeError` Across 3 SEO API Routes
- **Finding ID:** SEO-001
- **Severity:** High
- **Current behavior:** `lib/seo/update-notifier.ts:21` defines `notifySearchEnginesOfUpdate(urls: string[])` and calls `urls.filter(...)` at `L24` (outside the `try` block at `L27`). However, `app/api/seo/ai-optimize/route.ts:148-151`, `app/api/seo/ping/route.ts:37-40`, and `app/api/seo/settings/route.ts:135-138` all pass an object `{ url: ..., siteType: ... }` instead of `string[]`, throwing `TypeError: urls.filter is not a function`.
- **Exact evidence and file references:** `lib/seo/update-notifier.ts:21-27`; `app/api/seo/ai-optimize/route.ts:148-151`; `app/api/seo/ping/route.ts:37-40`; `app/api/seo/settings/route.ts:135-138`.
- **Verification method:** Signature and call-site inspection.
- **Root cause:** API routes were updated or written against an object signature while `update-notifier.ts` expects `string[]`.
- **Business impact:** Saving SEO settings, running AI SEO optimization, or pinging search engines fails or crashes on the notification step.
- **Recommendation:** Update all three callers to pass `[url]` (or overload `notifySearchEnginesOfUpdate` to accept `string[] | { url: string; siteType?: string }` and move `urls.filter` inside `try/catch`). Also trigger `notifySearchEnginesOfUpdate` when a `Blog` transitions to `PUBLISHED`.
- **Existing infrastructure to reuse:** `lib/seo/update-notifier.ts`.
- **Dependencies:** None.
- **Risks:** Low.
- **Acceptance criteria:** `POST /api/seo/settings`, `/api/seo/ai-optimize`, and `/api/seo/ping` execute without `TypeError`.
- **Priority:** P1
- **Confidence level:** High

### SEO-002 — Missing Authentication & Tenant Ownership Checks on `/api/seo/*`
- **Finding ID:** SEO-002
- **Severity:** High
- **Current behavior:**
  1. `app/api/seo/settings/route.ts` `GET` (`L11-71`) has **no authentication check**.
  2. `app/api/seo/settings/route.ts` `POST` (`L73-167`) checks `session?.user?.email` (`L82-85`) but **never verifies** that the user owns or administers `companyId`.
  3. `app/api/seo/health/route.ts` (`L8-86`) is **completely unauthenticated**.
  4. `app/api/seo/ping/route.ts` (`L9-58`) allows any signed-in user to ping platform-wide sitemaps (`SALESMANPRO`, `GHUBA`), not just `SUPER_ADMIN`.
- **Exact evidence and file references:** `app/api/seo/settings/route.ts:11-85`; `app/api/seo/health/route.ts:8-86`; `app/api/seo/ping/route.ts:9-58`.
- **Verification method:** Inspection of auth guards across all `/api/seo/*` handlers (contrasting with `ai-optimize/route.ts:36-55`).
- **Root cause:** Missing `resolveAuthorizedCompany` / `SUPER_ADMIN` guards.
- **Business impact:** Any authenticated user can overwrite another store's SEO title, description, and keywords; unauthenticated callers can probe store SEO health.
- **Recommendation:** Enforce `resolveAuthorizedCompany` on `/api/seo/settings` (`GET`/`POST`) and `/api/seo/health`, and restrict platform-wide `/api/seo/ping` to `SUPER_ADMIN` (or tenant-scoped `resolveAuthorizedCompany`).
- **Existing infrastructure to reuse:** `resolveAuthorizedCompany` (`lib/auth/authorization.ts`).
- **Dependencies:** None.
- **Risks:** None.
- **Acceptance criteria:** Cross-tenant or unauthenticated calls to `/api/seo/settings` and `/api/seo/health` return 401/403.
- **Priority:** P0 / P1
- **Confidence level:** High

### SEO-003 — Blog Listings Index Missing `generateMetadata` & Sitemap Gaps
- **Finding ID:** SEO-003
- **Severity:** Medium
- **Current behavior:**
  1. `app/site/[slug]/blog/listings/page.tsx:1-96` has **no `generateMetadata`** and **no JSON-LD** (`CollectionPage` / `Blog`).
  2. `app/site/[slug]/blog/listings/[id]/page.tsx:108-120` omits `customSEO` and `requestHost` when generating JSON-LD (though `generateMetadata` at `L84-95` passes `customSEO`).
  3. `app/sitemap.ts:154-212` omits `/blog/listings` index, `/blog/categories`, and `WebsitePage` routes from tenant sitemaps.
- **Exact evidence and file references:** `app/site/[slug]/blog/listings/page.tsx:1-96`; `app/site/[slug]/blog/listings/[id]/page.tsx:84-95, 108-120`; `app/sitemap.ts:154-212`.
- **Verification method:** Code inspection.
- **Root cause:** Metadata and sitemap coverage added primarily for individual articles and products.
- **Business impact:** Tenant blog index pages lack unique titles, descriptions, canonicals, and Open Graph tags; search engines do not discover blog index or custom pages via `sitemap.xml`.
- **Recommendation:** Add `generateMetadata` + `BreadcrumbList`/`Blog` JSON-LD to `app/site/[slug]/blog/listings/page.tsx`, pass `customSEO` & `requestHost` to JSON-LD in `[id]/page.tsx`, and add `/blog/listings` + visible `WebsitePage` entries to `app/sitemap.ts`.
- **Existing infrastructure to reuse:** `SEOService.generate` (`lib/seo/seo-service.ts`), `app/sitemap.ts`.
- **Dependencies:** None.
- **Risks:** Low.
- **Acceptance criteria:** Every tenant blog listing page and article page emits valid canonical, OG, and JSON-LD metadata; `sitemap.xml` includes `/blog/listings` and published `WebsitePage` URLs.
- **Priority:** P1
- **Confidence level:** High
