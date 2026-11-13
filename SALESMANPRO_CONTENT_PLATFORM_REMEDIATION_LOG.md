# SALESMANPRO CONTENT PLATFORM — REMEDIATION LOG

**Date:** 2026-11-13  
**Status:** Phase 1–16 Audit, Core Upgrades & Verification Completed

---

## Summary of Code & Schema Changes

### 1. Database Schema (`prisma/schema.prisma`)
- Extended `ROLES` with `EDITORIAL_MANAGER`, `EDITOR`, `CONTRIBUTOR`, `SOCIAL_MANAGER`, `ANALYST`.
- Extended `BlogStatus` with `IDEA`, `ASSIGNED`, `SUBMITTED`, `UNDER_REVIEW`, `REVISION_REQUESTED`, `APPROVED`, `SCHEDULED`, `UPDATED`, `REJECTED`.
- Extended `Blog` with `articleType`, `seriesId`, `seriesOrder`, `language`, `visibility`, `scheduledAt`, `timezone`, `expiresAt`, `canonicalUrl`, `redirectFrom`, `readingTimeMinutes`, `wordCount`, `assignedToId`, `reviewerId`, `approvedById`, `approvedAt`, `editorialBrief`, `deadline`, `aiAssisted`, `aiModelUsed`, `isDeleted`, `deletedAt`, `version`, `blocks`.
- Extended `Comment` with `companyId`, `parentId` (self-relation `BlogCommentReplies`), `authorName`, `authorEmail`, `status`, `reportCount`, `reports`, `likes`, `isEdited`, `updatedAt`.
- Added models: `BlogRevision`, `BlogEditorialComment`, `BlogAuditLog`, `BlogReaction`, `BlogBookmark`, `BlogPoll`, `BlogPollVote`, `NewsletterSubscriber`, `NewsletterCampaign`.
- Extended `SocialPlatform` with `LINKEDIN`, `X`, `WHATSAPP` and linked `SocialMediaPost.blogId` to `Blog`.

### 2. Core Services (`lib/blog/`, `lib/social/`, `lib/seo/`)
- `lib/blog/permissions.ts`: Granular editorial RBAC (`hasEditorialPermission`, `canMutateArticle`, `canDeleteArticle`).
- `lib/blog/lifecycle.ts`: Idempotent state machine (`transitionBlogStatus`), `executeScheduledPublications`, `BlogAuditLog` & `BlogRevision` recording.
- `lib/blog/contentService.ts`: `upsertBlog`, `autosaveBlog`, `restoreBlogRevision`, `duplicateBlog`, `queryPublicBlogs`, `computeReadingMetrics`, `slugifyTitle`.
- `lib/blog/newsletterService.ts`: `subscribeToNewsletter`, `unsubscribeByToken`, `sendNewsletterCampaign`.
- `lib/blog/aiEditorialService.ts`: `runEditorialAIAssist` integrated with `aiService` & `enforceAiStudioAccess`.
- `lib/blog/distributionService.ts`: `distributeBlogToSocial` with independent `SocialPublication` tracking and manual share fallback.
- `lib/social/adapters/linkedinAdapter.ts`, `xAdapter.ts`, `whatsappAdapter.ts` + registration in `lib/social/adapters/index.ts` and `lib/social/types.ts`.
- `lib/seo/structured-data.ts`: Added `buildArticleSchema` (`BlogPosting` / `NewsArticle`).

### 3. API Routes & Public/Admin Pages
- Secured `app/api/admin/post-blog/route.ts` with `requireAuth: true`, `resolveAuthorizedCompany`, and RBAC.
- Fixed `app/api/site/blogs/route.ts` to return only `PUBLISHED`, `PUBLIC`, non-deleted, non-expired articles.
- Replaced hardcoded mock metrics in `app/api/admin/dashboard/blog/[slug]/route.ts` with real `BlogDailyMetric`, `Blog`, `Comment`, and `NewsletterSubscriber` queries.
- Added `app/api/admin/[slug]/blogs/route.ts`, `app/api/admin/[slug]/blogs/[id]/route.ts`, `ai/route.ts`, `distribute/route.ts`, `blog-comments/route.ts`, `newsletter/route.ts`, `blog-analytics/route.ts`.
- Added `app/api/site/[slug]/blog/[id]/comments/route.ts`, `engage/route.ts`, `newsletter/subscribe/route.ts`, `newsletter/unsubscribe/route.ts`, and `app/site/[slug]/blog/rss.xml/route.ts`.
- Fixed tenant isolation, `PUBLISHED` filtering, `generateMetadata`, and JSON-LD in `app/site/[slug]/blog/listings/[id]/page.tsx`, `listings/page.tsx`, `companyprofile/blog/[id]/page.tsx`, and `companyprofile/blog/page.tsx`.
- Updated `app/sitemap.ts` to include published tenant `Blog` routes.
- Wired `components/site/NewsletterSection/NewsletterSection.tsx` and `components/website-builder/sections/NewsletterSection.tsx` to live subscribe API.
- Added `components/blog/ArticleEngagementSection.tsx` into `BlogReaderClient.tsx`.
- Added localStorage autosave, draft recovery banner, `articleType`, and `scheduledAt` to `components/AddBlogModal.tsx`.

