# SALESMANPRO CONTENT PLATFORM — ARCHITECTURE AUDIT

**Audit Date:** 2026-11-13  
**Scope:** Prisma Schema, Blog/Content/Podcast Models, Admin & Public APIs, Website Builder, Media, AI, Email, Analytics, Social Distribution.

---

## 1. Executive Summary

SalesmanPro has strong foundational infrastructure (multi-tenant `Company` scoping, `Website`/`WebsitePage`/`WebsiteSection` builder, `BlogDailyMetric` telemetry, `CentralAIService` + `creditLedger`, `EmailService` + BullMQ, and `SocialService` + AES-256-GCM token encryption). However, prior to remediation, the blog and content publishing layer operated as a fragmented collection of disconnected pages with critical security, data-integrity, and workflow gaps:

- **Duplicate/Parallel Content Models:** `Blog` (line 2766) and `Content` (line 7933) in `prisma/schema.prisma` both store articles, videos, and album references (`photoAlbumId`, `videoAlbumId`), while `HelpArticle` (line 14396) and `Podcast` (line 6954) exist separately.
- **Unauthenticated & Cross-Tenant Leaks:** `app/api/admin/post-blog/route.ts` lacked `{ requireAuth: true }`; `app/api/site/blogs/route.ts` and public listing pages (`app/site/[slug]/blog/listings/page.tsx`, `app/site/[slug]/companyprofile/blog/page.tsx`) exposed `DRAFT` and `ARCHIVED` posts; public detail pages (`app/site/[slug]/blog/listings/[id]/page.tsx` and `companyprofile/blog/[id]/page.tsx`) queried `prisma.blog.findFirst` without `companyId` or `status: "PUBLISHED"`.
- **Mock/Stubbed UIs:** `app/admin/[slug]/media-articles/ArticleManagementClient.tsx`, `app/admin/[slug]/travel-blog/AdminBlogClient.tsx`, `app/blog/page.tsx`, `components/site/NewsletterSection/NewsletterSection.tsx`, and `components/website-builder/sections/NewsletterSection.tsx` were disconnected from backend APIs. `app/api/admin/dashboard/blog/[slug]/route.ts` returned hardcoded mock chart arrays (`trafficOverview`, `engagementMetrics`).

---

## 2. Component Architecture Map

| Component | Existing Implementation | Actual Functionality | Defects | Recommendation |
|---|---|---|---|---|
| **Core Blog Model** | `prisma/schema.prisma` (`Blog`, `SeoBlog`, `BlogMetrics`) | Stores title, slug, HTML content, categories, tags, paywall pricing, media | `BlogStatus` only had `DRAFT/PUBLISHED/ARCHIVED`; no revisions, audit logs, editorial comments, or scheduling timezone | Extended `Blog`, `BlogStatus`, added `BlogRevision`, `BlogEditorialComment`, `BlogAuditLog` |
| **Parallel Content Model** | `prisma/schema.prisma` (`Content`, `ContentStatus`, `ContentType`) + `app/api/admin/content/*` | Manages `VIDEO`, `IMAGE_GALLERY`, `VIRTUAL_TOUR`, `INTERACTIVE_3D` | Duplicates `Blog` fields (`photoAlbumId`, `videoAlbumId`, `publishDate`, `excerpt`) | Keep `Content` for 3D/Virtual Tours; standardize editorial publishing on `Blog` (`articleType`) |
| **Admin Blog CRUD API** | `app/api/admin/post-blog/route.ts`, `get-all-blogs/route.ts` | Upserts `Blog` and `SeoBlog`, invalidates Redis cache | `post-blog` lacked `requireAuth: true` and tenant/role checks (IDOR risk) | Secured with `requireAuth: true`, `resolveAuthorizedCompany`, and `lib/blog/permissions.ts` |
| **Editorial Workflow API** | *(Missing before remediation)* | No submission, review, revision request, approval, or scheduled runner | Writers could set `status: "PUBLISHED"` directly | Added `app/api/admin/[slug]/blogs/*`, `lib/blog/lifecycle.ts`, `lib/blog/permissions.ts` |
| **Admin Blog UIs** | `app/admin/[slug]/blogs/BlogsClient.tsx`, `components/AddBlogModal.tsx` | 5-step modal with `ReactQuill` and S3 `uploadSingleMedia` | No autosave, no draft recovery, no content type selector; `media-articles` & `travel-blog` used hardcoded arrays | Added localStorage autosave + recovery banner to `AddBlogModal.tsx`; deprecate mock-only pages |
| **Public Blog Pages** | `app/site/[slug]/blog/listings/*`, `companyprofile/blog/*` | Renders blog list, detail reader, reading progress bar, M-Pesa paywall | Missing `companyId` & `PUBLISHED` filter (cross-tenant & draft leak); no `generateMetadata` | Enforced `companyId` + `PUBLISHED` + `isDeleted: false` + `SEOService` metadata & JSON-LD |
| **Reader Engagement** | `hooks/useContentTelemetry.ts`, `prisma.Comment` | Telemetry tracks `BLOG_VIEW`, `BLOG_READ`, `BLOG_LIKE`, `BLOG_SHARE`, `BLOG_BOOKMARK` | `Comment` had no `parentId`, `status`, `reportCount`; no public comment/reaction API | Extended `Comment`, added `BlogReaction`, `BlogBookmark`, `BlogPoll`, and `ArticleEngagementSection` |
| **Newsletter** | `components/site/NewsletterSection/*`, `components/website-builder/sections/NewsletterSection.tsx` | Rendered email form UI | `console.log` / `toast.success` only — no DB model or API | Added `NewsletterSubscriber`, `NewsletterCampaign`, `lib/blog/newsletterService.ts`, and wired forms |
| **Social Distribution** | `lib/social/socialService.ts`, `lib/social/adapters/*` | OAuth + AES-256-GCM tokens + BullMQ publishing for FB, IG, TikTok, YouTube | Missing LinkedIn, X, WhatsApp adapters; `SocialMediaPost` lacked `blogId` | Added `linkedinAdapter`, `xAdapter`, `whatsappAdapter`, `blogId` link, and `distributionService.ts` |
| **SEO & Sitemap** | `lib/seo/seo-service.ts`, `structured-data.ts`, `app/sitemap.ts` | Canonical isolation, OpenGraph, Product/Store/Service JSON-LD | No `BlogPosting`/`NewsArticle` JSON-LD; `sitemap.ts` omitted tenant blogs; no RSS feed | Added `buildArticleSchema`, tenant blog routes in `sitemap.ts`, and `blog/rss.xml/route.ts` |
| **AI Infrastructure** | `lib/ai/aiService.ts`, `creditLedger.ts` | Multi-provider AI routing with credit ledger & kill-switch | No editorial AI assistant endpoints for articles | Added `lib/blog/aiEditorialService.ts` & `POST /api/admin/[slug]/blogs/[id]/ai` |
| **Analytics** | `BlogDailyMetric`, `app/api/admin/dashboard/blog/[slug]/route.ts` | `useContentTelemetry` -> `/api/analytics/events` -> `BlogDailyMetric` | Dashboard route queried non-existent `blog.views` and returned hardcoded mock chart arrays | Replaced mock charts with real `BlogDailyMetric` queries + added `/api/admin/[slug]/blog-analytics` |

