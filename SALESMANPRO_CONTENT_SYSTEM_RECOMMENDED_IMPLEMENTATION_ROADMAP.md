# SALESMANPRO CONTENT SYSTEM RECOMMENDED IMPLEMENTATION ROADMAP
**Phase 0 — Dependency-Ordered Upgrade Plan**  
**Audit Mode:** Strict Read-Only Investigation (Awaiting Explicit Authorization to Implement)

---

## Phase 1 — P0 Security, Data Integrity & Broken-Link Hotfixes (Immediate)
1. **Lock down `/api/media/*` (`MEDIA-001`):** Remove unauthenticated `else if (explicitCompanyId)` fallback in `upload-session`, `verify-upload`, and `assets`; enforce `resolveAuthorizedCompany`. Replace copy-pasted `app/api/admin/media/route.ts` (`MEDIA-002`).
2. **Fix `/api/admin/content/*` IDORs & `get-all-blogs` (`ARCH-002`):** Enforce `companyId: context.companyId` on all `Content` queries/mutations, remove `?companyID=`/`body.companyId` overrides, and add `isDeleted: false` to `get-all-blogs`.
3. **Fix `/api/seo/*` Auth & Runtime `TypeError` (`SEO-001`, `SEO-002`):** Add `resolveAuthorizedCompany` / `SUPER_ADMIN` checks to `/api/seo/settings`, `/health`, `/ping`; pass `string[]` to `notifySearchEnginesOfUpdate`.
4. **Fix Cron & RBAC Fail-Open Guards (`RBAC-001`, `RBAC-002`):** Add editorial roles (`EDITOR`, `WRITER`, `EDITORIAL_MANAGER`, `CONTRIBUTOR`, `SOCIAL_MANAGER`, `ANALYST`) to `DASHBOARD_ROLES`; fail closed when `actorRole` is missing in `lifecycle.ts`; remove hardcoded `CRON_SECRET` fallback; add RBAC to `editorial_comment` & `SCHEDULED` creation.
5. **Sanitize Public Article HTML (`SEC-002`):** Add `isomorphic-dompurify` / `sanitize-html` in `upsertBlog` and `BlogReaderClient.tsx`, and escape comment text in reply emails.
6. **Fix SSR Edit Data-Loss & Public Broken Links (`EDIT-001`, `PUB-001`):** Hydrate full `content` via `GET /api/admin/[slug]/blogs/${id}` before opening `AddEditBlogModal`; fix `BlogsClient.tsx` links to `/blog/listings/${slug}`, `BlogReaderClient` back link to `/blog/listings`, and theme `BlogSection` links.
7. **Fix Newsletter Campaign Email Template (`DIST-001`):** Implement `CUSTOM_NEWSLETTER` in `lib/email/types.ts` and `lib/email/templates/renderer.ts`.

## Phase 2 — Editor, Autosave, Preview & Cache Correctness
1. **Cache Invalidation (`ARCH-003`, `PERF-001`):** Add `revalidateTag(\`blogs-\${companyId}\`)` and `revalidatePath` to `invalidateBlogCaches`.
2. **Server Autosave & Revision Diff (`EDIT-002`):** Wire `AddBlogModal` to `PATCH /api/admin/[slug]/blogs/${id}` (`action: "autosave"`) with 409 conflict handling, plus side-by-side revision diff UI.
3. **Preview Mode & Missing Metadata (`EDIT-003`):** Add Desktop/Mobile preview drawer, `articleType`, `canonicalUrl`, `scheduledAt`, `authorId` inputs, and Unpublish-to-Draft button in Inspector.
4. **Media Library Picker (`MEDIA-003`):** Embed `MediaLibraryPickerModal` in `AddBlogModal` (cover + inline Quill image) and `WebsiteBuilderStudio`.

## Phase 3 — Pages, Website Builder & Admin Consolidation
1. **Navigation Editor & `BlogLayout` Fix (`PAGE-001`):** Add `headerItems` / `footerColumns` CRUD to `WebsiteBuilderStudio`'s `Nav` tab and wire `BlogLayout/header/Header.tsx` to `config.navigation`.
2. **Dynamic `BlogFeedSection` (`PAGE-002`):** Add a reusable blog feed section to `AuthenticTemplateRenderer` & `SectionPickerModal`.
3. **Retire Duplicate Mock Admin Routes (`ARCH-005`):** Redirect `media-articles`, `content-library`, `travel-blog`, and `media-dashboard` to `/admin/[slug]/blogs` and clean up `CATEGORY_MENUS.ts`.

## Phase 4 — Reader Experience, Search, Engagement & SEO Polish
1. **Public Search & Filters (`PUB-002`):** Expose search bar, category tabs, and tag chips in `app/site/[slug]/blog/listings/BlogsClient.tsx` and fix `categories/page.tsx` & `helpcenter/page.tsx` (`"use client"`).
2. **Reader UX (`PUB-003`, `PUB-004`):** Unify `BlogReaderClient` bookmark button with `/engage`, add TOC, breadcrumbs, related posts, `BlogPoll` UI, and deduplicated `PATCH` comment reporting.
3. **SEO Completeness (`SEO-003`, `PAGE-003`):** Add `generateMetadata` + JSON-LD to `blog/listings/page.tsx` and include `/blog/listings` + visible `WebsitePage` routes in `app/sitemap.ts`.

## Phase 5 — Social Queue, Analytics Reconciliation & AI Polish
1. **Social Distribution (`DIST-002`, `DIST-003`):** Enqueue scheduled blog social posts into `socialJobQueue`; check `apiRes.status >= 400` in `linkedinAdapter`; guard TikTok/YouTube against image-only posts; fix fallback `articleUrl` slug.
2. **Analytics & AI (`ANLY-001`, `AI-001`):** Fix like double-counting in `blog-analytics/route.ts`; hydrate real `views` on public listings; tag `feature: "BLOG_CMS"` in `aiEditorialService.ts`.

