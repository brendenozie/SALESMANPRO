# SALESMANPRO CONTENT EDITOR AND PUBLISHING WORKFLOW REVIEW
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
The backend publishing lifecycle (`lib/blog/lifecycle.ts`, `lib/blog/contentService.ts`) is surprisingly mature: it implements a 12-state `BlogStatus` machine, optimistic concurrency autosave, revision snapshots, editorial comments, audit logs, and atomic scheduled publishing. However, the **editor UI (`components/AddBlogModal.tsx` & `app/admin/[slug]/blogs/BlogsClient.tsx`)** fails to expose key backend capabilities, suffers from an **SSR edit data-loss bug**, lacks **desktop/mobile preview**, and uses **two different API surfaces** (`/api/admin/post-blog` vs `/api/admin/[slug]/blogs/[id]`).

---

## 2. Capability Matrix

| Capability | Status | Evidence |
|---|---|---|
| Rich Text (Headings H1–H3, Bold, Italic, Underline, Strike, Lists, Link, Blockquote, Code) | **Implemented** | `components/AddBlogModal.tsx:31-39, 460-472` (`react-quill-new`) |
| Tables, Video Embeds, Image Captions, Reusable Blocks | **Missing** | Not in Quill toolbar; `Blog.blocks` JSON has no editor UI or public renderer |
| LocalStorage Autosave & Recovery | **Implemented** | `components/AddBlogModal.tsx:152-189, 336-362` (1500ms debounce) |
| Server-Side Autosave (`version` optimistic lock) | **Backend only** | `lib/blog/contentService.ts:321-389` & `app/api/admin/[slug]/blogs/[id]/route.ts:85-108` unused by UI |
| Desktop / Mobile Preview Mode | **Missing** | Only external `"Public Blog"` link (`BlogsClient.tsx:430-436`) and Step 5 summary card (`AddBlogModal.tsx:682-738`) |
| Duplicate Article | **Implemented** | `BlogsClient.tsx:198-215` -> `PATCH /api/admin/[slug]/blogs/[id]` (`action: "duplicate"`) |
| Lifecycle Transitions & Scheduling | **Implemented (with gaps)** | `BlogsClient.tsx:233-256, 809-841`; `lib/blog/lifecycle.ts:57-313` |
| Unpublish (Move `PUBLISHED` -> `DRAFT`) | **Missing in UI** | `BlogsClient.tsx:815` omits `DRAFT` button even though `VALID_TRANSITIONS` allows `PUBLISHED -> DRAFT` (`lifecycle.ts:28`) |
| Revision History & Restore | **Implemented (no diff)** | `BlogsClient.tsx:979-997` lists revisions + Restore button; no side-by-side diff/compare |
| Metadata (`canonicalUrl`, `ogImage`, `author`, `scheduledAt`, `articleType`) | **Backend only** | Accepted by `post-blog/route.ts` / `Blog` schema, but missing inputs in `AddBlogModal.tsx` |

---

## 3. Detailed Findings

### EDIT-001 — SSR Edit Data-Loss Bug (`content: undefined` Wipes Article Body)
- **Finding ID:** EDIT-001
- **Severity:** Critical
- **Current behavior:** `app/admin/[slug]/blogs/page.tsx:90-127` serializes `rawBlogs` into `BlogItem[]` **without** the `content` field. When an admin opens `BlogsClient.tsx` and clicks Edit on an SSR-rendered card (`L596-599, 1018-1024`) before `reloadArticles()` runs, `AddEditBlogModal` receives `initialData` with `content: undefined` and can overwrite the article body with an empty string on save.
- **Exact evidence and file references:** `app/admin/[slug]/blogs/page.tsx:90-127`; `app/admin/[slug]/blogs/BlogsClient.tsx:596-599, 1018-1024`; `components/AddBlogModal.tsx:140-150`.
- **Verification method:** Code inspection of SSR props and modal state initialization.
- **Root cause:** SSR query omits `content` for payload size, but `BlogsClient.tsx` does not fetch `GET /api/admin/[slug]/blogs/${id}` before opening the edit modal.
- **Business impact:** Silent data loss of full article bodies when editing existing posts.
- **Recommendation:** Fetch `GET /api/admin/[slug]/blogs/${id}` when opening the edit modal (or hydrate `content` on demand with a loading spinner) before initializing `AddEditBlogModal`.
- **Existing infrastructure to reuse:** `app/api/admin/[slug]/blogs/[id]/route.ts` `GET` handler (already returns full `content`, `blocks`, `seo`, `revisions`).
- **Dependencies:** None.
- **Risks:** None.
- **Acceptance criteria:** Opening Edit on any SSR-loaded article loads and preserves the exact persisted `content` and `seo` fields.
- **Priority:** P0
- **Confidence level:** High

### EDIT-002 — Server-Side Autosave & Revision Comparison Disconnected from Editor
- **Finding ID:** EDIT-002
- **Severity:** High
- **Current behavior:** `AddBlogModal.tsx:152-189` only saves drafts to `localStorage`. Meanwhile, `lib/blog/contentService.ts:321-389` and `app/api/admin/[slug]/blogs/[id]/route.ts:85-108` implement full server-side autosave with optimistic concurrency (`expectedVersion` -> HTTP 409 conflict), which is never called. Revision history in `BlogsClient.tsx:979-997` has no diff/comparison view.
- **Exact evidence and file references:** `components/AddBlogModal.tsx:152-189`; `app/api/admin/[slug]/blogs/[id]/route.ts:85-108`; `app/admin/[slug]/blogs/BlogsClient.tsx:979-997`.
- **Verification method:** Code inspection of client hooks and `PATCH` handler.
- **Root cause:** Editor modal was built against legacy `/api/admin/post-blog` and `localStorage` before `autosaveBlog` was added.
- **Business impact:** Drafts edited on one device are unavailable on another; concurrent editors can silently overwrite each other without seeing the 409 conflict; editors cannot compare revisions before restoring.
- **Recommendation:** Wire `AddBlogModal` (when editing an existing `id`) to debounced `PATCH /api/admin/[slug]/blogs/${id}` (`action: "autosave"`) with 409 conflict resolution UI, and add a side-by-side revision diff modal in `BlogsClient.tsx`.
- **Existing infrastructure to reuse:** `autosaveBlog` (`lib/blog/contentService.ts:321-389`).
- **Dependencies:** EDIT-001.
- **Risks:** Debounce must avoid creating excessive `BlogRevision` rows (e.g., 10–15s debounce or coalesce autosaves).
- **Acceptance criteria:** Edits persist across browsers/devices; concurrent edits surface a conflict prompt; revisions can be compared before restore.
- **Priority:** P1
- **Confidence level:** High

### EDIT-003 — Missing Preview Mode, Media Library Picker, and Metadata Inputs
- **Finding ID:** EDIT-003
- **Severity:** High
- **Current behavior:**
  1. No in-editor Desktop/Mobile preview mode exists.
  2. `AddBlogModal.tsx` uses `ImageUploader` for new uploads only—no Media Library picker to reuse existing `MediaAsset` items.
  3. `canonicalUrl`, `ogImage`, `author` selection, `scheduledAt`, and `articleType` (`ARTICLE`, `NEWS`, `TUTORIAL`, `CASE_STUDY`, etc.) have no UI inputs in `AddBlogModal.tsx`, even though backend models/APIs support them.
  4. `BlogsClient.tsx:815` has no "Unpublish to Draft" button in the Inspector.
- **Exact evidence and file references:** `components/AddBlogModal.tsx:140-150, 270-285, 501-510, 614-665`; `app/admin/[slug]/blogs/BlogsClient.tsx:430-436, 809-841`.
- **Verification method:** Line-by-line inspection of `AddBlogModal.tsx` and `BlogsClient.tsx`.
- **Root cause:** Multi-step wizard (`AddBlogModal`) was not updated when `Blog` schema gained editorial, scheduling, and SEO fields.
- **Business impact:** Writers cannot preview how an article renders on mobile/desktop before publishing, cannot reuse uploaded images, cannot set canonical URLs or content types, and cannot unpublish a post back to `DRAFT` from the Inspector.
- **Recommendation:** Add a responsive Desktop/Mobile Preview drawer, integrate `MediaLibraryPicker` (backed by authenticated `/api/media/assets`), expose `articleType`, `canonicalUrl`, `scheduledAt`, and `authorId` fields, and add an `"Unpublish (Move to Draft)"` button in `BlogsClient.tsx`.
- **Existing infrastructure to reuse:** `MediaLibraryClient` asset query, `VALID_TRANSITIONS.PUBLISHED -> DRAFT` (`lib/blog/lifecycle.ts:28`).
- **Dependencies:** MEDIA-001 (fix `/api/media/assets` auth first).
- **Risks:** Low.
- **Acceptance criteria:** Authors can preview drafts in desktop/mobile viewports, pick existing media, set `articleType` and `canonicalUrl`, and unpublish live articles.
- **Priority:** P1
- **Confidence level:** High

### EDIT-004 — Editor Suitability for Long-Form & Rich Media (`react-quill-new` Limitations)
- **Finding ID:** EDIT-004
- **Severity:** Medium
- **Current behavior:** `AddBlogModal.tsx:31-39` configures a basic `react-quill-new` toolbar without inline image insertion from Media Library, tables, video embeds, callouts, or reusable blocks, while `Blog.blocks` (`Json?`) sits unused.
- **Exact evidence and file references:** `components/AddBlogModal.tsx:31-39, 460-472`; `prisma/schema.prisma:2869`.
- **Verification method:** Inspection of Quill `modules.toolbar` and `BlogReaderClient.tsx`.
- **Root cause:** Minimal Quill config without custom embed/image handlers or block rendering.
- **Business impact:** Long-form tutorials, case studies, and news articles lack tables, inline captioned images, and embedded videos.
- **Recommendation:** Keep `react-quill-new` for backward compatibility (avoiding an unnecessary rewrite) while adding custom inline image (via Media Library), video embed, and table support—or a structured block toggle—and rendering `blocks` safely on the public reader.
- **Existing infrastructure to reuse:** `react-quill-new`, `Blog.blocks`, `lib/media/centralMediaService.ts`.
- **Dependencies:** SEC-002 (HTML sanitization).
- **Risks:** Quill HTML output must be sanitized on both save and render.
- **Acceptance criteria:** Editors can insert captioned inline images, embeds, and tables that render cleanly on mobile and desktop.
- **Priority:** P2
- **Confidence level:** High

