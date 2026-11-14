# SALESMANPRO PUBLIC BLOG AND READER EXPERIENCE AUDIT
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
While multi-tenant subdomain/custom-domain routing (`middleware.ts`), paywall SSR content stripping (`app/site/[slug]/blog/listings/[id]/page.tsx`), and `ArticleEngagementSection.tsx` are solid foundations, **the public blog reader experience is currently broken in production navigation**. Listing cards link to `/blog/${slug}` (which 404s), the reader's "Back to Articles" links to `/blog/products`, bookmarking calls a non-existent `/me/content` endpoint, `BlogReaderClient` renders unsanitized HTML (`dangerouslySetInnerHTML`), search/category/tag filters are hidden from the UI, and theme blog sections (`MediaLayout`, `BlogLayout`, `RealEstateLayout`) point to dead routes.

---

## 2. Capability Matrix

| Capability | Status | Evidence |
|---|---|---|
| Subdomain & Custom Domain Routing | **Implemented** | `middleware.ts:206-316` |
| Platform Hub Blog (`/blog`) | **Mock / Static** | `app/blog/page.tsx:13-50, 185-194` (hardcoded `BLOG_POSTS`, dead newsletter form) |
| Tenant Blog Listing (`/site/[slug]/blog/listings`) | **Broken Links & No Filters** | `BlogsClient.tsx:112, 130, 145, 171, 189` links to `/blog/${slug}` (404); `categoriesData={[]}`; `views: 0` |
| Article Detail (`/site/[slug]/blog/listings/[id]`) | **Implemented (with gaps)** | `BlogReaderClient.tsx:45-437` (progress bar, telemetry, M-Pesa paywall); missing TOC, breadcrumbs, related posts, `blocks` renderer |
| Reader HTML Rendering Safety | **XSS Risk** | `BlogReaderClient.tsx:336-341` uses raw `dangerouslySetInnerHTML` without sanitizer |
| Reader Bookmarks (Header button) | **Broken** | `BlogReaderClient.tsx:197` calls missing `/api/site/${companyId}/me/content` |
| Comments, Replies & Abuse Reporting | **Implemented (gaps)** | `app/api/site/[slug]/blog/[id]/comments/route.ts:36-249` (in-memory rate limit, unthrottled `PATCH` report) |
| Reactions & Polls | **Partial** | `engage/route.ts` supports `react`, `bookmark`, `vote`; `ArticleEngagementSection.tsx` lacks Poll UI |
| Auxiliary Blog Pages (`about`, `contact`, `categories`, `helpcenter`) | **Broken / Stubs** | `contact/page.tsx:26-37` (`console.log`), `categories/page.tsx:58` (`/blog/products`), `helpcenter/page.tsx:50` (missing `"use client"`) |
| Theme Blog Sections (`MediaLayout`, `BlogLayout`, `RealEstateLayout`) | **Broken Links** | Link to `/${storeSlug}/article/...`, `#`, `/realestate/blog/...` |

---

## 3. Detailed Findings

### PUB-001 — Broken Article Links Across `BlogsClient.tsx` and Theme Blog Sections (404s)
- **Finding ID:** PUB-001
- **Severity:** Critical
- **Current behavior:**
  1. `app/site/[slug]/blog/listings/BlogsClient.tsx:112, 130, 145, 171, 189` links article cards to `/blog/${blog.slug}` instead of `/blog/listings/${blog.slug}`, resulting in 404s because `app/site/[slug]/blog/[id]/page.tsx` does not exist.
  2. `BlogReaderClient.tsx:221` sets `Back to Articles` to `/blog/products`.
  3. `PopularBlogsSection` (`BlogLayout`) omits `slug` from mapped items (`L56-63`), causing all dynamic cards to link to `"#"` (`L154`).
  4. `MediaLayout/FeaturedArticlesSection` links to `/${storeSlug}/article/${art.slug}`; `RealEstateLayout/BlogSection` links to `/realestate/blog/${post.slug}`.
- **Exact evidence and file references:** `app/site/[slug]/blog/listings/BlogsClient.tsx:112, 130, 145, 171, 189`; `app/site/[slug]/blog/listings/[id]/BlogReaderClient.tsx:221`; `components/site/layouts/BlogLayout/body/components/PopularBlogsSection/index.tsx:56-63, 154`; `components/site/layouts/MediaLayout/body/components/FeaturedArticlesSection/index.tsx:98, 170`; `components/site/layouts/RealEstateLayout/body/components/BlogSection/index.tsx:97`.
- **Verification method:** Route resolution trace against `app/site/[slug]/blog/` directory and `middleware.ts`.
- **Root cause:** Inconsistent route conventions (`/blog/[slug]` vs `/blog/listings/[slug]`) across listing, reader, and theme components.
- **Business impact:** Readers clicking any article on a tenant's blog listing or storefront homepage hit 404 errors or `#` dead links.
- **Recommendation:** Standardize all tenant blog links to `/blog/listings/${slug || id}` (which `middleware.ts` rewrites to `/site/${slug}/blog/listings/${id}` on subdomains/custom domains, or `/site/${slug}/blog/listings/${id}` when accessed on hub host), and add a redirect route at `app/site/[slug]/blog/[id]/page.tsx` -> `/blog/listings/${id}` for backward compatibility.
- **Existing infrastructure to reuse:** `app/site/[slug]/blog/listings/[id]/page.tsx`, `middleware.ts:261-316`.
- **Dependencies:** None.
- **Risks:** Ensure links work on both custom domains/subdomains AND `/site/[slug]/...` path-based previews.
- **Acceptance criteria:** Clicking any article card in `BlogsClient` or any theme `BlogSection` opens the live article page with HTTP 200.
- **Priority:** P0 (Immediate)
- **Confidence level:** High

### PUB-002 — Search, Category, and Tag Discovery Missing from Public Blog UI
- **Finding ID:** PUB-002
- **Severity:** High
- **Current behavior:** `queryPublicBlogs` (`lib/blog/contentService.ts:509-597`) supports full-text `q` search, `category`, `tag`, `articleType`, and pagination. However, `app/site/[slug]/blog/listings/page.tsx:78, 89` passes `categoriesData={[]}` and `views: 0`, and `BlogsClient.tsx` renders no search input, category filter tabs, or tag chips. Meanwhile, `app/site/[slug]/blog/categories/page.tsx:58` links to `/blog/products?category=...` and `app/blog/page.tsx` has an unused `activeCategory` filter.
- **Exact evidence and file references:** `app/site/[slug]/blog/listings/page.tsx:78, 89`; `app/site/[slug]/blog/listings/BlogsClient.tsx:44-265`; `app/site/[slug]/blog/categories/page.tsx:58`; `app/blog/page.tsx:13-50`.
- **Verification method:** Code inspection of `page.tsx` and `BlogsClient.tsx`.
- **Root cause:** UI components were never wired to `queryPublicBlogs` filter parameters.
- **Business impact:** Readers cannot search or filter articles by category or tag on tenant blogs.
- **Recommendation:** Query distinct categories/tags for the tenant in `listings/page.tsx`, pass `views` from `BlogDailyMetric`/`BlogMetrics`, and add a URL-synced Search Bar + Category/Tag filter bar to `BlogsClient.tsx`. Fix `categories/page.tsx` to link to `/blog/listings?category=...`.
- **Existing infrastructure to reuse:** `queryPublicBlogs` (`lib/blog/contentService.ts:509-597`).
- **Dependencies:** PUB-001.
- **Risks:** Low.
- **Acceptance criteria:** Readers can search by keyword, filter by category/tag, and paginate with URL query params (`?q=&category=&tag=&page=`).
- **Priority:** P1
- **Confidence level:** High

### PUB-003 — Missing Reader Enhancements (TOC, Breadcrumbs, Related Posts, `blocks` Rendering, Poll UI) & Broken Bookmark Button
- **Finding ID:** PUB-003
- **Severity:** Medium
- **Current behavior:**
  1. `BlogReaderClient.tsx:197` calls `/api/site/${blog.companyId}/me/content` for header bookmarks, which returns 404 (route does not exist), while `ArticleEngagementSection.tsx` already implements working bookmarks via `/api/site/${slug}/blog/${id}/engage`.
  2. `BlogReaderClient.tsx` has no Table of Contents, no breadcrumbs, no related articles, no previous/next article links, and ignores `blog.blocks`.
  3. `ArticleEngagementSection.tsx` has no UI for `BlogPoll` (`engage/route.ts` supports `vote`).
- **Exact evidence and file references:** `app/site/[slug]/blog/listings/[id]/BlogReaderClient.tsx:197, 233-246, 336-341, 412-432`; `components/blog/ArticleEngagementSection.tsx:1-330`; `app/api/site/[slug]/blog/[id]/engage/route.ts:1-116`.
- **Verification method:** Code inspection of `BlogReaderClient.tsx`, `ArticleEngagementSection.tsx`, and `app/api/site/[slug]/me/`.
- **Root cause:** Top/bottom buttons in `BlogReaderClient` were built before `ArticleEngagementSection` and `/engage` were introduced.
- **Business impact:** Header bookmark button silently fails; long-form articles lack TOC/related reading; polls cannot be voted on.
- **Recommendation:** Unify `BlogReaderClient` engagement buttons with `ArticleEngagementSection` state via `/api/site/${slug}/blog/${id}/engage`, add auto-generated TOC from H2/H3 headings, add breadcrumbs + related articles, and add `BlogPoll` rendering.
- **Existing infrastructure to reuse:** `ArticleEngagementSection.tsx`, `app/api/site/[slug]/blog/[id]/engage/route.ts`.
- **Dependencies:** SEC-002 (sanitize HTML before TOC/rendering).
- **Risks:** Low.
- **Acceptance criteria:** Header bookmark syncs with `ArticleEngagementSection`; TOC, breadcrumbs, related posts, and polls render and function end-to-end.
- **Priority:** P2
- **Confidence level:** High

### PUB-004 — Comment Abuse Reporting Lacks Deduplication & Rate Limiting
- **Finding ID:** PUB-004
- **Severity:** Medium
- **Current behavior:** `app/api/site/[slug]/blog/[id]/comments/route.ts:215-249` (`PATCH`) increments `reportCount` and auto-hides (`status: "PENDING"`) at `>= 3` reports (`L240`) with **no rate limit or visitor deduplication**. `POST` (`L14-26`) uses an in-memory `Map` rate limiter (ineffective across serverless/multi-instance deployments) and interpolates `cleanContent` into reply email HTML without entity escaping (`L182`).
- **Exact evidence and file references:** `app/api/site/[slug]/blog/[id]/comments/route.ts:14-26, 182, 215-249`.
- **Verification method:** Code inspection of `comments/route.ts`.
- **Root cause:** Missing `visitorId` tracking in `Comment.reports` JSON and missing Redis rate limiter.
- **Business impact:** Any anonymous user can hide any comment in 3 `PATCH` requests; reply notification emails are vulnerable to HTML injection.
- **Recommendation:** Deduplicate `PATCH` reports by `visitorId`/IP in `Comment.reports`, add Redis rate limiting, and HTML-escape `cleanContent` in `EmailService` data.
- **Existing infrastructure to reuse:** Redis (`ioredis` in `package.json`), `Comment.reports` JSON field.
- **Dependencies:** None.
- **Risks:** Low.
- **Acceptance criteria:** Duplicate reports from the same visitor are rejected; reply emails escape user-supplied HTML characters.
- **Priority:** P1
- **Confidence level:** High

