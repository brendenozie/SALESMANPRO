# SALESMANPRO CONTENT MEDIA LIBRARY AND ASSET MANAGEMENT REVIEW
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
The underlying media pipeline (`lib/media/centralMediaService.ts`, `lib/media-optimizer.ts`, `lib/media/unifiedUploadEngine.ts`, and `MediaLibraryClient.tsx`) is well-engineered with AWS S3 presigned uploads, CloudFront CDN delivery, `sharp` WebP variant generation (320px/720px/1080px + blurDataUrl), BullMQ HLS video transcoding, and strict MIME/path-traversal validation (verified by `npm run test:media`). However, **three `/api/media/*` route handlers contain a critical unauthenticated tenant-bypass fallback**, `app/api/admin/media/route.ts` is a **copy-pasted `cases` API**, and the **Blog Editor (`AddBlogModal.tsx`) cannot browse or reuse Media Library assets**.

---

## 2. Capability Matrix

| Capability | Status | Evidence |
|---|---|---|
| S3 Presigned Upload + CloudFront Delivery | **Implemented** | `lib/media/centralMediaService.ts:130-281`; `lib/media-optimizer.ts:55-71` |
| Image Optimization (WebP 320/720/1080 + EXIF strip + blur) | **Implemented** | `lib/media-optimizer.ts:76-202` |
| Video Transcoding (BullMQ HLS) | **Implemented** | `lib/media/centralMediaService.ts:414`; `lib/media/queue/video-transcode.worker.ts` |
| MIME Whitelist, Size Caps & Path Traversal Guard | **Implemented** | `lib/media/centralMediaService.ts:33-102` (`test:media` passed) |
| Media Library Admin UI (`/admin/[slug]/media-library`) | **Implemented** | `app/admin/[slug]/media-library/MediaLibraryClient.tsx` |
| Media API Auth & Tenant Isolation | **CRITICAL FLAW** | `app/api/media/upload-session`, `verify-upload`, `assets` fall back to `explicitCompanyId` when unauthenticated |
| `/api/admin/media/route.ts` | **Broken (Wrong Entity)** | `app/api/admin/media/route.ts:1-296` queries `prisma.case` (`getCases`, `createCase`) |
| Media Library Reuse in Blog Editor | **Missing** | `components/AddBlogModal.tsx:614-622` only supports fresh `ImageUploader` upload, no `/api/media/assets` picker |
| Alt Text / Captions / Attribution Metadata on `MediaAsset` | **Incomplete** | `MediaLibraryClient.tsx` lacks inline alt-text/caption editing synced to `Blog` |

---

## 3. Detailed Findings

### MEDIA-001 — Unauthenticated Tenant-Bypass Fallback in `/api/media/*` Routes
- **Finding ID:** MEDIA-001
- **Severity:** Critical
- **Current behavior:** In `app/api/media/upload-session/route.ts:38-43, 97-102`, `app/api/media/verify-upload/route.ts:34-39`, and `app/api/media/assets/route.ts:25-30, 69-74`, when `auth.success` is `false` (unauthenticated request), the handlers fall back to `else if (explicitCompanyId)` from the request body or query string.
- **Exact evidence and file references:** `app/api/media/upload-session/route.ts:38-43, 97-102`; `app/api/media/verify-upload/route.ts:34-39`; `app/api/media/assets/route.ts:25-30, 69-74`.
- **Verification method:** Direct inspection of auth resolution in all three route handlers.
- **Root cause:** Development/legacy fallback left in place after adding `resolveAuth`.
- **Business impact:** Any unauthenticated attacker on the internet can list, upload files to, verify, or soft-delete any tenant's `MediaAsset` records simply by supplying `?companyId=<targetId>`.
- **Recommendation:** Remove the `else if (explicitCompanyId)` unauthenticated fallback immediately. Require `auth.success === true` and `resolveAuthorizedCompany(auth.user, targetCompanyId)` on all `/api/media/*` endpoints.
- **Existing infrastructure to reuse:** `resolveAuthorizedCompany` (`lib/auth/authorization.ts`).
- **Dependencies:** Verify whether any public onboarding flow (e.g., rider onboarding) needs a dedicated, token-scoped upload route rather than open `/api/media/*`.
- **Risks:** Public/unauthenticated uploaders (if any exist) would break unless given a dedicated scoped endpoint.
- **Acceptance criteria:** Unauthenticated requests to `/api/media/assets`, `/api/media/upload-session`, and `/api/media/verify-upload` return HTTP 401; cross-tenant requests return HTTP 403.
- **Priority:** P0 (Immediate)
- **Confidence level:** High

### MEDIA-002 — `app/api/admin/media/route.ts` Is a Copy-Pasted `Cases` API
- **Finding ID:** MEDIA-002
- **Severity:** High
- **Current behavior:** `app/api/admin/media/route.ts:1-296` implements `getCases` and `createCase` querying `prisma.case`, rather than media assets.
- **Exact evidence and file references:** `app/api/admin/media/route.ts:1-296`.
- **Verification method:** File inspection.
- **Root cause:** Copy-paste error when scaffolding admin media route.
- **Business impact:** Any admin component or external integration calling `/api/admin/media` hits the legal/support `Case` model instead of `MediaAsset`.
- **Recommendation:** Replace `app/api/admin/media/route.ts` with a proper tenant-scoped `MediaAsset` handler (or proxy to `centralMediaService`) gated by `resolveAuthorizedCompany`.
- **Existing infrastructure to reuse:** `lib/media/centralMediaService.ts`.
- **Dependencies:** None.
- **Risks:** Check if anything in the repo actually calls `/api/admin/media` expecting `Case` records before replacing.
- **Acceptance criteria:** `/api/admin/media` manages `MediaAsset` records for the authorized tenant.
- **Priority:** P1
- **Confidence level:** High

### MEDIA-003 — Blog Editor Lacks Media Library Picker (Duplicate Uploads & No Asset Reuse)
- **Finding ID:** MEDIA-003
- **Severity:** Medium
- **Current behavior:** `components/AddBlogModal.tsx:614-622` uses `ImageUploader` (`uploadSingleMedia`) for cover images, and `react-quill-new` has no Media Library browser. Authors cannot search or reuse existing `MediaAsset` images across articles.
- **Exact evidence and file references:** `components/AddBlogModal.tsx:21-22, 49-80, 614-622`; `app/admin/[slug]/media-library/MediaLibraryClient.tsx`.
- **Verification method:** Code inspection of `AddBlogModal.tsx` and `MediaLibraryClient.tsx`.
- **Root cause:** `AddBlogModal` predates `MediaLibraryClient` and `/api/media/assets`.
- **Business impact:** Authors re-upload the same brand/product images repeatedly, creating duplicate S3 objects and inconsistent alt text.
- **Recommendation:** Extract a reusable `MediaLibraryPickerModal` from `MediaLibraryClient.tsx` and wire it into both `AddBlogModal.tsx` (cover image + inline Quill image button) and `WebsiteBuilderStudio`'s `ImageSelectorField.tsx`.
- **Existing infrastructure to reuse:** `MediaLibraryClient.tsx`, `/api/media/assets`, `components/website-builder/editor/ImageSelectorField.tsx`.
- **Dependencies:** MEDIA-001.
- **Risks:** Low.
- **Acceptance criteria:** Authors can browse/search existing store media and insert WebP CDN URLs with alt text into blog covers and article bodies.
- **Priority:** P2
- **Confidence level:** High

