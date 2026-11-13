# SALESMANPRO CONTENT READER EXPERIENCE AUDIT

**Audit Date:** 2026-11-13  
**Scope:** Public Blog Routes, Themes, Reader Interaction, Comments, Moderation, and Community.

---

## 1. Public Blog Routes & Multi-Theme Support

SalesmanPro renders tenant blogs across multiple theme routes (`app/site/[slug]/blog/listings/*`, `app/site/[slug]/companyprofile/blog/*`, `app/site/[slug]/companyprofilelight/blog/*`, `app/site/[slug]/logistics/blog/*`) and integrates with `WebsiteBuilder` (`lib/website-builder/registry/content.ts`).

### Pre-Remediation Defects Found
1. **Cross-Tenant & Draft Data Leak:** `app/site/[slug]/blog/listings/[id]/page.tsx` and `app/site/[slug]/companyprofile/blog/[id]/page.tsx` queried `prisma.blog.findFirst` by `slug`/`id` **without** filtering by `companyId` or `status: "PUBLISHED"`.
2. **Draft Exposure on Listing Pages:** `app/site/[slug]/blog/listings/page.tsx` and `app/site/[slug]/companyprofile/blog/page.tsx` fetched `/api/admin/get-all-blogs?companyId=...`, which returned `DRAFT` and `ARCHIVED` posts to public visitors.
3. **Static Hub Blog:** `app/blog/page.tsx` rendered a hardcoded 3-item `BLOG_POSTS` array.

### Implemented Fixes
- Public detail pages now resolve `company = await findCompanyCached(slug, "lean")` and strictly filter by `companyId: company.id`, `status: "PUBLISHED"`, `isDeleted: false`, `visibility: { in: ["PUBLIC", "MEMBERS_ONLY"] }`, and non-expired (`expiresAt`).
- Public listing pages now call `queryPublicBlogs()` (`lib/blog/contentService.ts`) directly, supporting category, tag, and search filtering while excluding drafts and archived/expired posts.

---

## 2. Reader Engagement, Comments & Moderation

### Pre-Remediation State
- `BlogReaderClient.tsx` had reading progress (`useScroll`/`useSpring`), M-Pesa paywall unlock (`/api/content/access`, `/api/content/checkout`), and `useContentTelemetry` tracking.
- **Missing:** No comment form or comment list on blog articles; `Comment` model lacked `parentId`, `status`, and `reportCount`; `app/api/admin/[slug]/comments/route.ts` only moderated `marketplaceListingComment` (product comments), not blog comments.

### Implemented Upgrades
- **Comments & Threaded Replies:** `GET/POST/PATCH /api/site/[slug]/blog/[id]/comments` with HTML/XSS stripping, 5-requests/minute IP rate limiting, private `authorEmail` redaction, threaded `parentId` replies, and reader abuse reporting (auto-flagging to `PENDING` at 3 reports).
- **Reactions, Bookmarks & Polls:** `GET/POST /api/site/[slug]/blog/[id]/engage` backed by `BlogReaction`, `BlogBookmark`, and `BlogPoll`/`BlogPollVote`.
- **UI Integration:** `components/blog/ArticleEngagementSection.tsx` mounted in `BlogReaderClient.tsx` with Likes, Bookmarks, WhatsApp/X/LinkedIn/Copy Share, Inline Newsletter Signup, and Threaded Comments.
- **Comment Moderation:** `GET/PATCH /api/admin/[slug]/blog-comments` enforces `MODERATE_COMMENTS` permission and supports `PENDING | APPROVED | HIDDEN | SPAM | DELETED`.

