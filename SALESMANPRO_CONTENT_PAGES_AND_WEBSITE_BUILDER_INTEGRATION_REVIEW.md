# SALESMANPRO CONTENT PAGES AND WEBSITE BUILDER INTEGRATION REVIEW
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
SalesmanPro has a dedicated Website Builder (`Website`, `WebsitePage`, `WebsiteSection`, `WebsiteRevision`) rendered via `WebsiteBuilderStudio.tsx` and `AuthenticTemplateRenderer.tsx`. While custom pages (`config.pages[]`) and draft/publish revisions work for static sections, **the Website Builder and the Blog CMS are largely disconnected**: custom pages cannot embed dynamic blog feeds, the `Nav` tab cannot edit navigation links, `BlogLayout` hardcodes its header links, and legacy `PageSection` / `Policy` / `FAQ` models remain separate.

---

## 2. Capability Matrix

| Capability | Status | Evidence |
|---|---|---|
| Website Draft/Publish & Revisions | **Implemented** | `WebsiteBuilderStudio.tsx:1715-1774`; `lib/website-builder/website-service.ts:245-279` |
| Custom Subpages (`WebsitePage` / `config.pages[]`) | **Implemented** | `WebsiteBuilderStudio.tsx:2383-2472`; `app/site/[slug]/[...pageSlug]/page.tsx:128-200` |
| Navigation Menu Editing (`headerItems` / `footerColumns`) | **Missing in UI** | `WebsiteBuilderStudio.tsx:2636-2704` (`Nav` tab only edits booleans & copyright text) |
| Dynamic Blog Section in Custom Pages | **Missing** | `AuthenticTemplateRenderer.tsx:279-385` (`renderCustomSection` has no blog feed type) |
| Theme Header Integration (`BlogLayout`) | **Broken / Hardcoded** | `components/site/layouts/BlogLayout/header/Header.tsx:89-94` hardcodes `navItems` |
| Legacy `PageSection` Model | **Disconnected** | `prisma/schema.prisma:2193-2225` unused by `AuthenticTemplateRenderer` |
| `Policy` & `FAQ` Management | **Disconnected** | Separate Prisma models (`1954-1964`, `9197-9211`), not unified with `WebsitePage` |

---

## 3. Detailed Findings

### PAGE-001 — Website Builder `Nav` Tab Lacks Menu Item Editor & `BlogLayout` Hardcodes Navigation
- **Finding ID:** PAGE-001
- **Severity:** High
- **Current behavior:** `WebsiteBuilderStudio.tsx:2636-2704` (`Nav` tab) only exposes `headerSettings` toggles (`sticky`, `showWhatsAppBtn`, `showAnnouncementBar`, `announcementBarText`) and `footerSettings.copyrightText`. There is no UI to add, edit, reorder, or delete `navigation.headerItems` or `navigation.footerColumns`. Furthermore, `components/site/layouts/BlogLayout/header/Header.tsx:89-94` hardcodes `navItems` (`/`, `/blog/listings`, `/blog/about`, `/blog/contact`), ignoring `config.navigation.headerItems`.
- **Exact evidence and file references:** `components/website-builder/editor/WebsiteBuilderStudio.tsx:2636-2704`; `components/site/layouts/BlogLayout/header/Header.tsx:89-94`.
- **Verification method:** Code inspection of `WebsiteBuilderStudio.tsx` and `BlogLayout/header/Header.tsx`.
- **Root cause:** Navigation schema (`Website.navigation` JSON) was defined in the data model without building a menu-item CRUD UI or wiring `BlogLayout` to read it.
- **Business impact:** Business owners cannot link newly created `WebsitePage` landing pages, `/blog/listings`, or policy pages into their site header or footer menus.
- **Recommendation:** Build a drag-and-drop/ordered `headerItems` & `footerColumns` editor in `WebsiteBuilderStudio`'s `Nav` tab (with page/blog picker) and update `BlogLayout/header/Header.tsx` (and other theme headers) to consume `config.navigation.headerItems` with sensible defaults.
- **Existing infrastructure to reuse:** `Website.navigation` JSON, `@dnd-kit/sortable` (already in `package.json:41`).
- **Dependencies:** None.
- **Risks:** Must preserve fallback default menus for stores that haven't customized `navigation`.
- **Acceptance criteria:** Admins can add/reorder/remove header & footer links to any `WebsitePage` or `/blog/listings` and see them live across themes including `BlogLayout`.
- **Priority:** P1
- **Confidence level:** High

### PAGE-002 — Custom `WebsitePage` Subpages Cannot Embed Dynamic Blog Feeds
- **Finding ID:** PAGE-002
- **Severity:** Medium
- **Current behavior:** `AuthenticTemplateRenderer.tsx:279-385` (`renderCustomSection`) supports static sections (`HeroSection`, `CtaBannerSection`, `FaqSection`, `NewsletterSection`, etc.), but has **no blog section type** (e.g., `blogGrid` / `latestArticles`).
- **Exact evidence and file references:** `components/website-builder/AuthenticTemplateRenderer.tsx:279-385`; `lib/website-builder/template-registry/content.ts:626-649`.
- **Verification method:** Inspection of `renderCustomSection` switch/map.
- **Root cause:** Blog sections exist only in category-specific theme layouts (`BlogLayout`, `MediaLayout`, `RealEstateLayout`) rather than as reusable Website Builder sections.
- **Business impact:** A business using an e-commerce, service, or custom landing page cannot drop a "Latest Articles" or "Featured Guides" block onto their homepage or campaign landing pages.
- **Recommendation:** Add a `BlogFeedSection` component to `components/website-builder/sections/` and register it in `renderCustomSection` and `SectionPickerModal.tsx`, querying `queryPublicBlogs` (`companyId`, `category`, `limit`).
- **Existing infrastructure to reuse:** `queryPublicBlogs` (`lib/blog/contentService.ts:509-597`), `SectionPickerModal.tsx`.
- **Dependencies:** PUB-001 (fix public article links first).
- **Risks:** Low.
- **Acceptance criteria:** Any store on any theme can add a dynamic Blog Feed section to a `WebsitePage` and click through to live articles.
- **Priority:** P2
- **Confidence level:** High

### PAGE-003 — Custom `WebsitePage` Routes Excluded from Tenant Sitemaps & Page Hierarchy Missing
- **Finding ID:** PAGE-003
- **Severity:** Medium
- **Current behavior:** `app/sitemap.ts:154-212` emits core routes, products, and blogs for tenant storefronts, but **never queries `prisma.websitePage`** (`isVisible: true`). Additionally, `WebsitePage` (`prisma/schema.prisma:12601-12620`) has no `parentId` for parent/child page hierarchy.
- **Exact evidence and file references:** `app/sitemap.ts:154-212`; `prisma/schema.prisma:12601-12620`.
- **Verification method:** Direct inspection of `app/sitemap.ts` and `prisma/schema.prisma`.
- **Root cause:** Sitemap generator was written before `WebsitePage` custom routes were added.
- **Business impact:** Custom landing pages and service/about pages created in Website Builder are not discoverable in `sitemap.xml`.
- **Recommendation:** Query `prisma.websitePage` (`companyId`, `isVisible: true`, `isHomepage: false`) in `app/sitemap.ts` and emit `${canonicalBase}/${p.slug}`; optionally add `parentId` for nested page URLs if needed.
- **Existing infrastructure to reuse:** `app/sitemap.ts:128-212`.
- **Dependencies:** None.
- **Risks:** Ensure draft/hidden pages (`isVisible: false` or `Website.status !== "PUBLISHED"`) are excluded.
- **Acceptance criteria:** Published, visible `WebsitePage` URLs appear in tenant `sitemap.xml`.
- **Priority:** P2
- **Confidence level:** High

