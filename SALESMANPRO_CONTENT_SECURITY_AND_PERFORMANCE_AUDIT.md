# SALESMANPRO CONTENT SECURITY & PERFORMANCE AUDIT

**Audit Date:** 2026-11-13  
**Scope:** Tenant Isolation, Role Authorization, XSS/CSRF/Rate Limiting, Caching, Query Efficiency, and Media Storage.

---

## 1. Critical Security Findings & Remediations

| Severity | Finding | Location | Remediation Applied |
|---|---|---|---|
| **CRITICAL** | Unauthenticated blog mutation endpoint (IDOR) | `app/api/admin/post-blog/route.ts` | Added `{ requireAuth: true }`, `resolveAuthorizedCompany()`, ownership verification, and `lib/blog/permissions.ts` RBAC checks |
| **CRITICAL** | Cross-tenant blog detail leak + draft exposure | `app/site/[slug]/blog/listings/[id]/page.tsx`, `companyprofile/blog/[id]/page.tsx` | Resolved tenant `company.id` via `findCompanyCached(slug, "lean")` and enforced `companyId`, `status: "PUBLISHED"`, `isDeleted: false` |
| **HIGH** | Public listing routes exposed `DRAFT` and `ARCHIVED` posts | `app/api/site/blogs/route.ts`, `app/site/[slug]/blog/listings/page.tsx`, `companyprofile/blog/page.tsx` | Filtered strictly by `status: "PUBLISHED"`, `visibility: "PUBLIC"`, `isDeleted: false`, and `expiresAt` |
| **HIGH** | Writers could self-publish without approval | `app/api/admin/post-blog/route.ts`, `app/api/admin/[slug]/blogs/route.ts` | Enforced `PUBLISH_ARTICLE` / `SCHEDULE_ARTICLE` permission; unauthorized publish attempts downgrade to `SUBMITTED` |
| **MEDIUM** | Comment spam & XSS risk | `app/api/site/[slug]/blog/[id]/comments/route.ts` | Added HTML tag stripping, `javascript:` URI removal, 5 req/min IP rate limit, private `authorEmail` redaction, and auto-flagging at 3 reports |

---

## 2. Performance & Scalability

- **Caching:** Public blog detail pages cache per-tenant (`public:blog-detail:${company.id}:${id}`, 300s TTL) and `invalidateBlogCaches()` purges tenant keys on every publish, update, restore, or delete.
- **Database Indexing:** Added compound indexes on `BlogRevision([blogId, version])`, `BlogAuditLog([blogId, createdAt])`, `BlogAuditLog([companyId, createdAt])`, `Comment([companyId])`, `Comment([status])`, `NewsletterSubscriber([companyId, status])`, and `NewsletterCampaign([companyId, status])`.
- **Media Storage:** Preserved `uploadSingleMedia` (`lib/media/unifiedUploadEngine.ts`) with AWS S3 presigned uploads and CDN delivery.
- **Analytics Isolation:** `app/api/admin/[slug]/blog-analytics/route.ts` and `app/api/admin/dashboard/blog/[slug]/route.ts` aggregate exclusively from tenant-scoped `BlogDailyMetric`, `Blog`, `Comment`, and `NewsletterSubscriber` records (removing all hardcoded mock series).

