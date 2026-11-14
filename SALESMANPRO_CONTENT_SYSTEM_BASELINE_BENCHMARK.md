# SALESMANPRO CONTENT SYSTEM BASELINE BENCHMARK
**Phase 0 — Evidence-Based Scoring Framework & Baseline Metrics**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Overall Score Summary

| Dimension | Score | Notes |
|---|---:|---|
| **Overall Weighted Functionality Score** | **50.65 / 100** | Strong backend services offset by broken public links, missing UI wiring, and critical security gaps |
| **User Experience (UX) Score** | **4.2 / 10** | Duplicate admin routes, missing editor preview/media picker, broken public blog links (404s) |
| **Technical Architecture Score** | **5.5 / 10** | Solid `Blog` lifecycle, S3/CloudFront, and AI credit ledger, but 4 fragmented content/page models |
| **Security Score** | **3.0 / 10** | Critical IDORs (`/api/admin/content`), unauthenticated `/api/media/*` bypass, raw HTML XSS, `DASHBOARD_ROLES` mismatch |
| **SEO Readiness Score** | **6.0 / 10** | Strong canonical/JSON-LD/robots, but `notifySearchEnginesOfUpdate` crashes, `/api/seo/*` lacks auth, listing index lacks metadata |

---

## 2. 15-Category Weighted Scoring Breakdown

| # | Category | Weight | Score (0–10) | Weighted | Confidence |
|---:|---|---:|---:|---:|---|
| 1 | Content architecture and data integrity | 8 | 5.5 | 4.40 | High |
| 2 | Content creation and editor | 12 | 5.0 | 6.00 | High |
| 3 | Publishing lifecycle and editorial workflow | 10 | 6.5 | 6.50 | High |
| 4 | Pages and website builder integration | 8 | 4.5 | 3.60 | High |
| 5 | Media management | 7 | 4.0 | 2.80 | High |
| 6 | Public blog and reader experience | 10 | 3.5 | 3.50 | High |
| 7 | Reader interactions and moderation | 6 | 5.5 | 3.30 | High |
| 8 | Search and content discovery | 5 | 4.0 | 2.00 | High |
| 9 | SEO and technical discoverability | 10 | 6.0 | 6.00 | High |
| 10 | Social media distribution | 5 | 6.0 | 3.00 | High |
| 11 | Newsletter and subscribers | 4 | 3.0 | 1.20 | High |
| 12 | Content analytics | 5 | 6.5 | 3.25 | High |
| 13 | AI-assisted content capabilities | 3 | 7.5 | 2.25 | High |
| 14 | Security and tenant isolation | 4 | 3.0 | 1.20 | High |
| 15 | Performance, reliability and accessibility | 3 | 5.5 | 1.65 | High |
| | **TOTAL** | **100** | — | **50.65** | **High** |

---

## 3. Category Evidence & Recommendations

1. **Content architecture & data integrity (5.5/10 | 4.40/8):** `Blog` + `BlogRevision` + `BlogAuditLog` are strong, but `Blog`/`Content`/`WebsitePage`/`PageSection` are fragmented, `Writer`/`Tag` are unlinked, `get-all-blogs` leaks soft-deleted rows, and `blogs/page.tsx` SSR omits `content`. **Fix:** Consolidate on `Blog` + `WebsitePage`, fix `get-all-blogs`, hydrate `content` on edit.
2. **Content creation & editor (5.0/10 | 6.00/12):** `react-quill-new` + `localStorage` autosave work, but server autosave (`action: "autosave"`) is unwired, desktop/mobile preview is missing, Media Library picker is missing, and SSR edit can wipe `content`. **Fix:** Hydrate edit data, wire server autosave, add preview & media picker.
3. **Publishing lifecycle & editorial workflow (6.5/10 | 6.50/10):** 12-state `BlogStatus` machine, atomic scheduling, and Inspector UI work (`test:content` passed), but `DASHBOARD_ROLES` omits 6 editorial roles, `actorRole` check fails open, and `editorial_comment` lacks RBAC. **Fix:** Sync `DASHBOARD_ROLES` and fail-close RBAC.
4. **Pages & website builder integration (4.5/10 | 3.60/8):** `WebsiteBuilderStudio` saves/publishes `WebsitePage` revisions, but `Nav` tab lacks menu-item CRUD, `BlogLayout` hardcodes nav, and `renderCustomSection` has no blog feed section. **Fix:** Add Nav item editor and `BlogFeedSection`.
5. **Media management (4.0/10 | 2.80/7):** S3/CloudFront/Sharp/HLS pipeline is strong (`test:media` passed), but `/api/media/*` has an unauthenticated `explicitCompanyId` bypass and `/api/admin/media` is a copy-pasted `cases` API. **Fix:** Enforce `resolveAuthorizedCompany` and integrate picker in editor.
6. **Public blog & reader experience (3.5/10 | 3.50/10):** Subdomain routing and paywall stripping work, but `BlogsClient` links to `/blog/${slug}` (404), `BlogReaderClient` has raw `dangerouslySetInnerHTML` XSS, broken `/me/content` bookmark, and theme sections have dead links. **Fix:** Fix all links to `/blog/listings/${slug}`, sanitize HTML, add TOC/related posts.
7. **Reader interactions & moderation (5.5/10 | 3.30/6):** Comments, moderation API, reactions, and bookmarks work, but `BlogPoll` has no UI, `PATCH` comment reporting lacks deduplication/rate-limit, and reply emails don't escape HTML. **Fix:** Deduplicate reports, escape email HTML, add Poll UI.
8. **Search & content discovery (4.0/10 | 2.00/5):** `queryPublicBlogs` supports DB search/category/tag/pagination, but `BlogsClient` exposes zero search/filter UI. **Fix:** Expose search bar, category tabs, and tag chips in `BlogsClient`.
9. **SEO & technical discoverability (6.0/10 | 6.00/10):** `robots.ts`, `sitemap.ts`, `SEOService`, and `test:seo` (6/6) are strong, but `notifySearchEnginesOfUpdate` throws `TypeError`, `/api/seo/settings` & `/health` lack auth, and `blog/listings/page.tsx` lacks `generateMetadata`. **Fix:** Fix notifier call sites, add auth, add listing metadata.
10. **Social media distribution (6.0/10 | 3.00/5):** 7 real adapters + AES-256-GCM (`test:social` passed), but scheduled posts aren't queued, LinkedIn ignores HTTP errors, and TikTok/YouTube fail on cover images. **Fix:** Enqueue scheduled posts, check LinkedIn status, filter video-only platforms.
11. **Newsletter & subscribers (3.0/10 | 1.20/4):** Subscribe/unsubscribe & consent work, **but `CUSTOM_NEWSLETTER` template is missing from `renderer.ts`**, causing all campaigns to send `TEST_EMAIL`. **Fix:** Implement `CUSTOM_NEWSLETTER` template.
12. **Content analytics (6.5/10 | 3.25/5):** Real DB metrics and `useContentTelemetry`, but `blog-analytics` double-counts likes and public listings hardcode `views: 0`. **Fix:** Reconcile like counts and surface real views.
13. **AI-assisted content capabilities (7.5/10 | 2.25/3):** 9 editorial tasks integrated with `CentralAIService` and atomic `creditLedger` + human-review guard. **Fix:** Tag `feature: "BLOG_CMS"` and surface `modelUsed`.
14. **Security & tenant isolation (3.0/10 | 1.20/4):** Critical IDORs in `/api/admin/content/*`, unauthenticated `/api/media/*` bypass, XSS in reader, unauthenticated `/api/seo/*`, hardcoded cron secret. **Fix:** Immediate P0 security hardening.
15. **Performance, reliability & accessibility (5.5/10 | 1.65/3):** Sharp WebP + Redis + BullMQ are solid, but `invalidateBlogCaches` misses `revalidateTag` and a11y is unverified. **Fix:** Add `revalidateTag` and WCAG AA audit.

---

## 4. Existing Automated Test Verification (Executed Read-Only)
- `npm run test:content`: **PASSED** (5/5 suites)
- `npm run test:seo`: **PASSED** (6/6 suites)
- `npm run test:media`: **PASSED** (6/6 suites)
- `npm run test:social`: **PASSED** (4/4 suites)
*(Note: These unit/service suites do not cover the unauthenticated `/api/media/*` fallback, `/api/admin/content` IDOR, `CUSTOM_NEWSLETTER` template fallback, or `BlogsClient` broken links identified via source inspection.)*

