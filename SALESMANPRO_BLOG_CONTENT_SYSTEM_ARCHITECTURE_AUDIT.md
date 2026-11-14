# SALESMANPRO BLOG & CONTENT SYSTEM ARCHITECTURE AUDIT
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation (Zero source code or schema modifications performed)

---

## 1. Executive Summary
SalesmanPro possesses an ambitious, multi-layered content infrastructure spanning Prisma models, editorial services, a website builder, a centralized S3/CloudFront media pipeline, an SEO engine, a 7-platform social distribution suite, and an AI credit-metered editorial assistant. However, the system suffers from **architectural fragmentation** (four separate content/page models: `Blog`, `Content`, `WebsitePage`, and `PageSection`), **disconnected UI/backend wiring**, and **critical security/correctness defects** (IDORs in `/api/admin/content`, unauthenticated tenant fallbacks in `/api/media/*`, broken public blog links, and a broken newsletter template).

---

## 2. Complete Implementation Inventory & Capability Classification

### Classification Legend
1. **Fully implemented and verified**
2. **Implemented but incomplete**
3. **UI exists but backend functionality is missing**
4. **Backend exists but UI does not expose it**
5. **Schema exists but functionality is not implemented**
6. **Disconnected from other relevant systems**
7. **Missing**
8. **Unable to verify**

### 2.1 Prisma Data Models (`prisma/schema.prisma`)
| Model / Enum | Lines | Purpose | Classification |
|---|---|---|---|
| `Blog` & `BlogStatus` | 2778–2876, 2939–2952 | Primary editorial article model (12-state lifecycle, paywall, SEO, blocks) | 2 — Implemented but incomplete (carries legacy `ContentType` fields; unlinked from `Writer`/`Tag`) |
| `BlogRevision` | 2954–2973 | Versioned snapshots (`isAutosave`, `version`, `blocks`) | 2 — Implemented but incomplete (autosave endpoint unused by UI) |
| `BlogEditorialComment` | 2975–2989 | Internal reviewer notes (`COMMENT`, `resolved`) | 2 — Implemented but incomplete (lacks RBAC on PATCH) |
| `BlogAuditLog` | 2991–3007 | Immutable editorial action trail | 1 — Fully implemented and verified |
| `BlogMetrics` & `BlogDailyMetric` | 2878–2885, 12872–12895 | Legacy counter vs. daily channel-scoped telemetry | 2 — Implemented but incomplete (legacy `BlogMetrics` lacks `companyId`; `blog-analytics` double-counts likes) |
| `SeoBlog` & `SEO` | 2887–2906 | Article-level and Company-level SEO overrides | 2 — Implemented but incomplete (SEO API endpoints lack auth/have runtime bug) |
| `Comment` | 2908–2937 | Public threaded reader comments + moderation | 2 — Implemented but incomplete (report endpoint lacks deduplication/rate-limit) |
| `BlogReaction`, `BlogBookmark`, `BlogPoll`, `BlogPollVote` | 3009–3066 | Reader engagement primitives | 4 — Backend exists, `BlogPoll` UI missing; `BlogReaderClient` bookmark hits missing `/me/content` |
| `NewsletterSubscriber` & `NewsletterCampaign` | 3068–3111 | Tenant-scoped subscribers & email campaigns | 2 — Implemented but broken (`CUSTOM_NEWSLETTER` template missing) |
| `Writer` | 7164–7186 | Writer profiles with `loginCode` & counters | 5 — Schema exists, unlinked from `Blog` |
| `Tag` | 7245–7256 | Normalized tag entity (linked only to `Podcast`) | 6 — Disconnected from `Blog` and `Content` (which use `String[]`) |
| `Content` | 8169–8207 | Separate legacy media/article model (`ContentStatus`) | 6 — Disconnected from `Blog`; API has critical IDORs |
| `ContentAccess` | 12850–12870 | Paywall unlock ledger (`BLOG`, `PODCAST`) | 1 — Fully implemented and verified |
| `Website`, `WebsitePage`, `WebsiteSection`, `WebsiteRevision` | 12582–12660 | Website Builder pages, sections, and revisions | 2 — Implemented but incomplete (no blog section adapter; no Nav item editor) |
| `PageSection` | 2193–2225 | Legacy page section model (`SectionType` enum) | 5 / 6 — Legacy model disconnected from `WebsiteSection` |
| `Policy` & `FAQ` | 1954–1964, 9197–9211 | Store policies and FAQs | 6 — Disconnected from unified CMS/Website Builder |
| `MediaAsset`, `MediaVersion`, `MediaJob` | Schema media block | Centralized S3/CloudFront DAM | 2 — Implemented but incomplete (API routes have unauthenticated tenant bypass) |

### 2.2 Backend Services, APIs & UI Routes
- **Core Blog Services**: `lib/blog/contentService.ts`, `lib/blog/lifecycle.ts`, `lib/blog/permissions.ts`, `lib/blog/aiEditorialService.ts`, `lib/blog/distributionService.ts`, `lib/blog/newsletterService.ts`.
- **Admin Blog UI**: `app/admin/[slug]/blogs/page.tsx`, `app/admin/[slug]/blogs/BlogsClient.tsx`, `components/AddBlogModal.tsx`, `components/admin/BlogDashboardClient.tsx`.
- **Duplicate/Orphaned Admin Content UI**: `app/admin/[slug]/content-library/ContentLibraryClient.tsx` (static mock, commented out), `app/admin/[slug]/media-articles/ArticleManagementClient.tsx` (static mock + `alert()`), `app/admin/[slug]/media-content/ContentLibraryClient.tsx` (live CRUD on `Content`), `app/admin/[slug]/travel-blog/AdminBlogClient.tsx` (static mock, orphaned), `app/admin/[slug]/media-dashboard/*` (orphaned).
- **Admin APIs**: `app/api/admin/[slug]/blogs/route.ts`, `app/api/admin/[slug]/blogs/[id]/route.ts`, `app/api/admin/[slug]/blogs/[id]/ai/route.ts`, `app/api/admin/[slug]/blogs/[id]/distribute/route.ts`, `app/api/admin/[slug]/blog-comments/route.ts`, `app/api/admin/[slug]/blog-analytics/route.ts`, `app/api/admin/[slug]/newsletter/route.ts`, `app/api/admin/post-blog/route.ts`, `app/api/admin/get-all-blogs/route.ts`, `app/api/admin/content/route.ts`, `app/api/admin/content/[id]/route.ts`, `app/api/cron/blogs/publish/route.ts`.
- **Public Blog & Site APIs**: `app/blog/page.tsx` (static mock), `app/site/[slug]/blog/page.tsx` (redirect), `app/site/[slug]/blog/listings/page.tsx`, `BlogsClient.tsx`, `app/site/[slug]/blog/listings/[id]/page.tsx`, `BlogReaderClient.tsx`, `components/blog/ArticleEngagementSection.tsx`, `app/api/site/blogs/route.ts`, `app/api/site/[slug]/blog/[id]/comments/route.ts`, `app/api/site/[slug]/blog/[id]/engage/route.ts`, `app/api/site/[slug]/newsletter/*`.

---

## 3. Detailed Findings

### ARCH-001 — Fragmented Content Models (`Blog`, `Content`, `WebsitePage`, `PageSection`)
- **Finding ID:** ARCH-001
- **Severity:** High
- **Current behavior:** Four separate Prisma models represent articles, media content, and website pages (`Blog` at `prisma/schema.prisma:2778`, `Content` at `8169`, `WebsitePage` at `12601`, `PageSection` at `2193`) with incompatible status enums (`BlogStatus` vs `ContentStatus` vs `Website.status`) and no shared editorial or media-library abstraction.
- **Exact evidence and file references:** `prisma/schema.prisma:2778-2876`, `8169-8207`, `12601-12620`, `2193-2206`; `app/admin/[slug]/media-content/ContentLibraryClient.tsx` vs `app/admin/[slug]/blogs/BlogsClient.tsx`.
- **Verification method:** Direct schema and UI/API inspection.
- **Root cause:** Organic feature additions across vertical templates (`MediaLayout`, `TravelLayout`, `WebsiteBuilder`) without consolidating onto `Blog` and `WebsitePage`.
- **Business impact:** Confusing admin navigation, duplicated engineering effort, inconsistent SEO/RBAC/audit coverage, and inability to reuse content across channels.
- **Recommendation:** Standardize all editorial content (articles, news, guides, case studies, announcements, media posts) on `Blog` using `articleType`, and all site pages/landing pages on `WebsitePage`. Deprecate `Content` and `PageSection` via a migration plan.
- **Existing infrastructure to reuse:** `Blog` model (`articleType`, `blocks`, `SeoBlog`, `BlogRevision`, `BlogAuditLog`) and `WebsitePage`/`WebsiteSection`.
- **Dependencies:** Data migration from `Content` to `Blog` (if production records exist).
- **Risks:** Breaking legacy `media-content` consumers if retired before data migration.
- **Acceptance criteria:** Single canonical editorial API (`/api/admin/[slug]/blogs`) and single page builder API (`/api/website-builder/[slug]`); no orphaned mock content routes in sidebar.
- **Priority:** P1
- **Confidence level:** High

### ARCH-002 — Critical IDORs & Cross-Tenant Leaks in `/api/admin/content` & `get-all-blogs`
- **Finding ID:** ARCH-002
- **Severity:** Critical
- **Current behavior:**
  1. `app/api/admin/content/route.ts:18-21` reads `?companyID=` (capital `ID`), bypassing `withApiHandler`'s `?companyId=` tenant check; `POST` (`L158`) accepts arbitrary `body.companyId` without matching `context.companyId`.
  2. `app/api/admin/content/[id]/route.ts:20-21, 124-125, 168-175` queries/mutates/deletes `prisma.content` by `{ id }` without `companyId: context.companyId`.
  3. `app/api/admin/get-all-blogs/route.ts:39-45` omits `isDeleted: false`, returning soft-deleted `Blog` records.
- **Exact evidence and file references:** `app/api/admin/content/route.ts:18-21, 158`; `app/api/admin/content/[id]/route.ts:13, 20-21, 124-125, 168-175`; `app/api/admin/get-all-blogs/route.ts:39-45`.
- **Verification method:** Code inspection of API handlers and `lib/hooks/withApiHandler.ts:234-240`.
- **Root cause:** Legacy routes bypassing `resolveAuthorizedCompany` and missing `isDeleted: false` predicate.
- **Business impact:** Any authenticated tenant admin can read, modify, or delete another tenant's `Content` records (severe multi-tenant data breach).
- **Recommendation:** Immediately enforce `companyId: context.companyId` on all `prisma.content` queries/mutations, remove `companyID` / `body.companyId` overrides, and add `isDeleted: false` to `get-all-blogs`.
- **Existing infrastructure to reuse:** `resolveAuthorizedCompany` (`lib/auth/authorization.ts`) and `withApiHandler` (`context.companyId`).
- **Dependencies:** None.
- **Risks:** Low — tightening tenant scope is backward-compatible for legitimate tenant traffic.
- **Acceptance criteria:** Cross-tenant requests to `/api/admin/content/*` return 403/404; soft-deleted blogs never appear in `get-all-blogs`.
- **Priority:** P0 (Immediate)
- **Confidence level:** High

### ARCH-003 — `invalidateBlogCaches` Fails to Invalidate Next.js `unstable_cache`
- **Finding ID:** ARCH-003
- **Severity:** High
- **Current behavior:** `lib/blog/contentService.ts:35-46` (`invalidateBlogCaches`) only deletes Redis keys (`cacheDel`), while `app/api/site/blogs/route.ts` caches public blogs using Next.js `unstable_cache` with tag `blogs-${companyId}` (300s TTL).
- **Exact evidence and file references:** `lib/blog/contentService.ts:35-46`; `app/api/site/blogs/route.ts`.
- **Verification method:** Code inspection of cache invalidation and public blog API.
- **Root cause:** `revalidateTag(\`blogs-\${companyId}\`)` and `revalidatePath` are not called in `invalidateBlogCaches`.
- **Business impact:** Newly published, updated, or unpublished articles remain stale on public APIs for up to 5 minutes.
- **Recommendation:** Add `revalidateTag(\`blogs-\${companyId}\`)` and `revalidatePath(\`/site/\${slug}/blog/listings\`)` inside `invalidateBlogCaches` (wrapped in `try/catch` for non-Next worker contexts).
- **Existing infrastructure to reuse:** `next/cache` (`revalidateTag`, `revalidatePath`) already used in `lib/website-builder/website-service.ts`.
- **Dependencies:** None.
- **Risks:** Calling `revalidateTag` from standalone worker/cron scripts requires `try/catch` guard.
- **Acceptance criteria:** Publishing or unpublishing an article immediately reflects on `/api/site/blogs` and public SSR pages.
- **Priority:** P1
- **Confidence level:** High

### ARCH-004 — `Writer` and `Tag` Models Disconnected from `Blog`
- **Finding ID:** ARCH-004
- **Severity:** Medium
- **Current behavior:** `Writer` (`prisma/schema.prisma:7164-7186`) has no relation to `Blog` (which uses `authorId -> User` and `authorName String?`). `Tag` (`7245-7256`) is only linked to `Podcast`, while `Blog` stores `tags String[]`.
- **Exact evidence and file references:** `prisma/schema.prisma:2778-2876, 7164-7186, 7245-7256`.
- **Verification method:** Schema inspection.
- **Root cause:** Separate schema additions for podcasts/writers not reconciled with `Blog`.
- **Business impact:** No centralized author bio/avatar pages on the public blog, inaccurate `Writer.totalArticles` counters, and unnormalized tag slugs/descriptions.
- **Recommendation:** Link `Blog.authorId` to `User` (with optional `Writer` profile lookup by `userId + companyId`) and add `/blog/authors/[id]` public attribution, or consolidate `Writer` into `StaffProfile`/`User` editorial metadata.
- **Existing infrastructure to reuse:** `User`, `Writer`, `Tag` Prisma models.
- **Dependencies:** Schema migration if foreign keys are added.
- **Risks:** Low.
- **Acceptance criteria:** Public articles display verified author bio/avatar; tag pages resolve cleanly by slug.
- **Priority:** P2
- **Confidence level:** High

### ARCH-005 — Duplicate / Mock Admin Content Pages in Navigation
- **Finding ID:** ARCH-005
- **Severity:** Medium
- **Current behavior:** `media-articles` (`ArticleManagementClient.tsx` with `alert()` stubs), `content-library` (commented out, static mock), `travel-blog` (orphaned, static mock), and `media-dashboard` (orphaned) coexist alongside `blogs` and `media-content`.
- **Exact evidence and file references:** `constant/CATEGORY_MENUS.ts:5271, 5277, 5295, 7030, 7226`; `app/admin/[slug]/media-articles/ArticleManagementClient.tsx:11-29`; `app/admin/[slug]/travel-blog/AdminBlogClient.tsx:34-78`; `app/admin/[slug]/content-library/ContentLibraryClient.tsx:31-39`.
- **Verification method:** Navigation mapping and client component inspection.
- **Root cause:** Vertical-specific placeholder pages left in `app/admin/[slug]/` after `blogs` was built.
- **Business impact:** Business owners in `"Media & Entertainment"` see both `media-articles` (broken mock) and `blogs` (real CMS), eroding trust.
- **Recommendation:** Remove/redirect `media-articles`, `content-library`, `travel-blog`, and `media-dashboard` to `/admin/[slug]/blogs` and consolidate `media-content` into the unified Content/Media workspace.
- **Existing infrastructure to reuse:** `app/admin/[slug]/blogs`.
- **Dependencies:** None.
- **Risks:** Bookmarked legacy URLs should 308 redirect to `/admin/[slug]/blogs`.
- **Acceptance criteria:** Zero mock/alert-stub content pages reachable from `CATEGORY_MENUS.ts`.
- **Priority:** P1
- **Confidence level:** High

