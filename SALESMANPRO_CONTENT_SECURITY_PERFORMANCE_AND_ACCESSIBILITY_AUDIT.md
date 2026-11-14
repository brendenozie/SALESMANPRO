# SALESMANPRO CONTENT SECURITY, PERFORMANCE AND ACCESSIBILITY AUDIT
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
This audit uncovered **four Critical/High security vulnerabilities** across the content and media stack:
1. Unauthenticated tenant-bypass fallbacks in `/api/media/*` (`MEDIA-001`).
2. Cross-tenant IDORs in `/api/admin/content/*` (`ARCH-002`).
3. Unsanitized `dangerouslySetInnerHTML` XSS exposure in `BlogReaderClient.tsx` (`SEC-002`).
4. Unauthenticated `/api/seo/settings` & `/api/seo/health` endpoints (`SEO-002`) plus a hardcoded `CRON_SECRET` fallback (`RBAC-002`).

On **performance**, `sharp` WebP optimization and Redis caching are strong, **but `invalidateBlogCaches` fails to call `revalidateTag`**, leaving `/api/site/blogs` stale for up to 300s. On **accessibility**, `BlogReaderClient` and `AddBlogModal` lack verified keyboard/ARIA testing and mobile preview.

---

## 2. Detailed Findings

### SEC-001 — Consolidated Multi-Tenant Auth & IDOR Remediation
- **Finding ID:** SEC-001
- **Severity:** Critical
- **Current behavior:**
  - `/api/admin/content/route.ts` (`?companyID=`, unvalidated `body.companyId`) & `/api/admin/content/[id]/route.ts` (`where: { id }` without `companyId`).
  - `/api/media/upload-session`, `/api/media/verify-upload`, `/api/media/assets` (`else if (explicitCompanyId)` when unauthenticated).
  - `/api/seo/settings` (`GET` unauthenticated, `POST` missing `companyId` ownership check) & `/api/seo/health` (unauthenticated).
  - `/api/cron/blogs/publish` (hardcoded fallback secret `"salesmanpro-cron-secret-key-2026"` + any store `ADMIN` can trigger cross-tenant).
- **Exact evidence and file references:** See `ARCH-002`, `MEDIA-001`, `SEO-002`, `RBAC-002`.
- **Verification method:** Code inspection of auth guards and Prisma `where` clauses.
- **Root cause:** Inconsistent adoption of `resolveAuthorizedCompany` across legacy and newer routes.
- **Business impact:** Cross-tenant read/write/delete exposure on `Content`, `MediaAsset`, and `SEO` models.
- **Recommendation:** Standardize every admin/media/SEO route on `resolveAuthorizedCompany` + fail-closed `401`/`403` responses.
- **Existing infrastructure to reuse:** `lib/auth/authorization.ts` (`resolveAuthorizedCompany`).
- **Dependencies:** None.
- **Risks:** Verify public upload flows before locking `/api/media/*`.
- **Acceptance criteria:** Automated tenant-isolation tests confirm 401 for unauthenticated and 403 for cross-tenant requests on all content/media/SEO routes.
- **Priority:** P0 (Immediate)
- **Confidence level:** High

### SEC-002 — Stored XSS Exposure in `BlogReaderClient.tsx` & Reply Email HTML Injection
- **Finding ID:** SEC-002
- **Severity:** High
- **Current behavior:**
  1. `app/site/[slug]/blog/listings/[id]/BlogReaderClient.tsx:336-341` renders `unlockedContent || blog.content` via raw `dangerouslySetInnerHTML={{ __html: ... }}` with **no HTML sanitization** (`DOMPurify` / `sanitize-html`).
  2. `app/api/site/[slug]/blog/[id]/comments/route.ts:182` interpolates `cleanContent` into reply notification email HTML without HTML-entity escaping.
- **Exact evidence and file references:** `app/site/[slug]/blog/listings/[id]/BlogReaderClient.tsx:336-341`; `app/api/site/[slug]/blog/[id]/comments/route.ts:182`.
- **Verification method:** Inspection of HTML rendering and email template interpolation.
- **Root cause:** Trusting Quill HTML output without server-side or client-side sanitization.
- **Business impact:** A compromised or malicious contributor can inject `<script>` or event-handler payloads (`onerror=`) that execute in readers' browsers on the store's domain.
- **Recommendation:** Sanitize `blog.content` on both ingestion (`upsertBlog`) and rendering (`BlogReaderClient.tsx`) using `isomorphic-dompurify` or `sanitize-html` with an explicit allowlist of safe formatting tags; HTML-escape comment text before email interpolation.
- **Existing infrastructure to reuse:** `lib/blog/contentService.ts` (`upsertBlog`), `BlogReaderClient.tsx`.
- **Dependencies:** Install `isomorphic-dompurify` or `sanitize-html` (post-approval).
- **Risks:** Ensure allowlist preserves safe `<iframe>` embeds (YouTube/Vimeo) only if explicitly permitted.
- **Acceptance criteria:** `<script>`, `onerror=`, and `javascript:` URIs are stripped before render; existing formatting renders identically.
- **Priority:** P0 (Immediate)
- **Confidence level:** High

### PERF-001 — Stale Public Blog Cache & Accessibility Gaps
- **Finding ID:** PERF-001
- **Severity:** Medium
- **Current behavior:**
  1. `invalidateBlogCaches` (`lib/blog/contentService.ts:35-46`) clears Redis keys but does not call `revalidateTag(\`blogs-\${companyId}\`)` used by `app/api/site/blogs/route.ts` (300s stale window).
  2. `AddBlogModal.tsx` and `BlogReaderClient.tsx` have no verified WCAG/keyboard-navigation audit or mobile preview mode.
- **Exact evidence and file references:** `lib/blog/contentService.ts:35-46`; `app/api/site/blogs/route.ts`; `components/AddBlogModal.tsx`; `app/site/[slug]/blog/listings/[id]/BlogReaderClient.tsx`.
- **Verification method:** Code inspection.
- **Root cause:** Next.js Data Cache (`unstable_cache`) added separately from Redis cache invalidation.
- **Business impact:** Delayed visibility of published/unpublished articles; potential keyboard/screen-reader friction in the editor modal.
- **Recommendation:** Call `revalidateTag(\`blogs-\${companyId}\`)` in `invalidateBlogCaches`; add keyboard focus trapping, `aria-label`s on icon buttons, and automated accessibility checks during Phase 4.
- **Existing infrastructure to reuse:** `next/cache` (`revalidateTag`).
- **Dependencies:** None.
- **Risks:** Low.
- **Acceptance criteria:** Public `/api/site/blogs` updates immediately on publish/unpublish; editor and reader pass WCAG AA contrast and keyboard navigation checks.
- **Priority:** P1
- **Confidence level:** High

