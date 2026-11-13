# SALESMANPRO CONTENT CREATION & EDITORIAL AUDIT

**Audit Date:** 2026-11-13  
**Scope:** Authoring Experience, Autosave & Recovery, Content Types, Editorial Roles, and Publishing Lifecycle.

---

## 1. Authoring & Editor Assessment (`components/AddBlogModal.tsx`)

### Pre-Remediation State
- **Editor Engine:** `react-quill-new` (`ReactQuill`) inside a 5-step modal (`Categorization`, `Content Details`, `Media Assets`, `SEO & Meta`, `Review & Publish`).
- **Media:** Uses `uploadSingleMedia` (`lib/media/unifiedUploadEngine.ts`) with AWS S3/CDN support and variant processing.
- **Critical Gaps:**
  - Zero autosave or local draft recovery — refreshing the browser or losing network connectivity lost all unsaved article text.
  - No revision history or rollback capability.
  - No content type differentiation (`articleType`), no scheduling timezone, and no duplication/cloning.
  - Parallel stub UIs (`app/admin/[slug]/media-articles/ArticleManagementClient.tsx` and `app/admin/[slug]/travel-blog/AdminBlogClient.tsx`) used hardcoded sample arrays and `alert()` dialogs.

### Implemented Upgrades
- **Local Autosave & Recovery:** `AddBlogModal.tsx` now persists draft state to `localStorage` every 1.5s and presents a recovery banner (`Recover` / `Dismiss`) when reopening with unsaved work, clearing the draft upon successful submission.
- **Server Autosave & Optimistic Concurrency:** `autosaveBlog()` in `lib/blog/contentService.ts` + `PATCH /api/admin/[slug]/blogs/[id]` (`action: "autosave"`) checks `expectedVersion` (returning `409 Conflict` on concurrent edits) and creates `BlogRevision` checkpoints (`isAutosave: true`).
- **Revision History & Duplication:** `restoreBlogRevision()` and `duplicateBlog()` in `lib/blog/contentService.ts` preserve full version snapshots and audit trails.

---

## 2. Content Types & Page Management

Extended `Blog` with `articleType` supporting:
`ARTICLE`, `NEWS`, `TUTORIAL`, `REVIEW`, `INTERVIEW`, `OPINION`, `VIDEO`, `PODCAST`, `GALLERY`, `KNOWLEDGE_BASE`, `LANDING_PAGE`, `CAMPAIGN`, `SERIES`, `EVERGREEN`.
Also added `seriesId`, `seriesOrder`, `language`, `visibility` (`PUBLIC | PRIVATE | RESTRICTED | MEMBERS_ONLY`), `canonicalUrl`, `redirectFrom`, `expiresAt`, `readingTimeMinutes`, `wordCount`, and `blocks` (JSON structured blocks) without duplicating underlying content records.

---

## 3. Editorial Roles & Publishing State Machine

- **Granular RBAC (`lib/blog/permissions.ts`):** Enforces role boundaries across `SUPER_ADMIN`, `ADMIN`, `EDITORIAL_MANAGER`, `EDITOR`, `WRITER`, `CONTRIBUTOR`, `SOCIAL_MANAGER`, `MODERATOR`, `ANALYST`, and `USER`. Writers cannot publish, approve, or delete others' articles.
- **State Machine (`lib/blog/lifecycle.ts`):**
  `IDEA → ASSIGNED → DRAFT → SUBMITTED → UNDER_REVIEW → REVISION_REQUESTED → APPROVED → SCHEDULED → PUBLISHED → UPDATED → ARCHIVED` (+ `REJECTED`).
- **Idempotency & Scheduling:** `transitionBlogStatus()` is idempotent on repeated target states; `executeScheduledPublications()` uses atomic conditional updates (`updateMany` where `status: "SCHEDULED"`) to prevent duplicate publication and automatically archives expired articles (`expiresAt <= now`).
- **Auditability:** Every create, update, transition, restore, soft-delete, and distribution writes an immutable `BlogAuditLog` record.

