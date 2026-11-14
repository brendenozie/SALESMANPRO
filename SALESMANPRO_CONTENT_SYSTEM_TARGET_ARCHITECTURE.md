# SALESMANPRO CONTENT SYSTEM TARGET ARCHITECTURE
**Phase 0 — Recommended Target CMS & Information Architecture**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Architectural Principles
1. **Consolidate, Don't Rewrite:** Preserve `Blog`, `BlogRevision`, `BlogAuditLog`, `Website`/`WebsitePage`, `MediaAsset`, `CentralAIService`, `EmailService`, and `socialService`—eliminate only the fragmented duplicates (`Content` mock pages, `PageSection`, `media-articles`, `travel-blog`, `content-library`).
2. **Two Canonical Content Pillars:**
   - **Editorial Content (`Blog`):** Articles, News, Announcements, Tutorials, Case Studies, Guides, Press Releases, Podcasts/Media Stories—differentiated by `articleType`, `categories`, `tags`, and `seriesId`.
   - **Site Pages (`WebsitePage` + `WebsiteSection`):** Homepage, About, Contact, Service Pages, Campaign Landing Pages, Legal/Policy Pages—managed in `WebsiteBuilderStudio` with dynamic `BlogFeedSection` blocks.
3. **Zero-Trust Multi-Tenancy:** Every admin, media, SEO, and AI endpoint must enforce `resolveAuthorizedCompany` + fail-closed `hasEditorialPermission`.
4. **Single Canonical Public URL Pattern:** `/blog/listings` (index) and `/blog/listings/[slug]` (article), mapped cleanly by `middleware.ts` across subdomains (`*.salesmanpro.store`) and custom domains.

---

## 2. Target Admin Information Architecture
Instead of scattered, duplicated sidebar links (`blogs`, `media-articles`, `media-content`, `content-library`, `travel-blog`), surface a **single unified Content workspace** under `/admin/[slug]/blogs` (or `/admin/[slug]/content`) with role-aware tabs:

| Workspace Tab | Purpose & Backing Infrastructure |
|---|---|
| **Overview** | Drafts, In Review, Scheduled, Published, Recent Activity (`BlogAuditLog`), Performance Summary (`BlogDailyMetric`) |
| **Articles & Content** | Unified `Blog` list (filterable by `articleType`, `status`, `category`, `author`), Editor Modal with Server Autosave, Preview (Desktop/Mobile), Revision Diff, and Editorial Inspector |
| **Pages & Navigation** | Deep-link to `WebsiteBuilderStudio` (`WebsitePage` + `Nav` menu editor + `BlogFeedSection`) |
| **Media Library** | Unified `MediaLibraryClient` (`MediaAsset` S3/CloudFront DAM), also embedded as a picker inside the Article Editor & Website Builder |
| **Engagement & Comments** | `Comment` moderation (`blog-comments`), `BlogPoll` manager, `NewsletterSubscriber` & `NewsletterCampaign` (`CUSTOM_NEWSLETTER` template) |
| **Distribution & SEO** | 7-platform `socialService` scheduler (`socialJobQueue`), `SeoStrategyTab` + per-article SEO preview |
| **Analytics** | Reconciled `BlogDailyMetric` + `useContentTelemetry` dashboard |

*(Simple solo-business mode: When a store has only 1 `ADMIN`/`OWNER`, the editor allows direct `Publish` / `Schedule` without mandatory review steps; when `WRITER`/`EDITOR` roles are assigned, the `DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED -> PUBLISHED` workflow activates automatically.)*

