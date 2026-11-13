# SALESMANPRO CONTENT SEO & DISCOVERABILITY AUDIT

**Audit Date:** 2026-11-13  
**Scope:** Canonical URLs, Metadata, Structured Data (JSON-LD), Sitemaps, RSS Feeds, and Search.

---

## 1. Existing SEO Infrastructure Assessment

`lib/seo/` provides strong multi-tenant canonical and metadata utilities:
- `canonical-builder.ts` isolates canonicals per surface (`SALESMANPRO`, `GHUBA`, `TENANT_STORE`) and strips internal `/site/[slug]` prefixes.
- `seo-service.ts` generates Next.js `Metadata` with OpenGraph, Twitter cards, and robot directives.
- `tests/seo-verification.test.ts` (`npm run test:seo`) verifies 6/6 host classification and canonical isolation cases.

### Pre-Remediation Gaps
1. **No Blog Detail `generateMetadata`:** `app/site/[slug]/blog/listings/[id]/page.tsx` and `companyprofile/blog/[id]/page.tsx` exported no `generateMetadata`, leaving article pages without dynamic titles, meta descriptions, canonicals, or OpenGraph images.
2. **Missing Article JSON-LD:** `lib/seo/structured-data.ts` handled `PRODUCT`, `VEHICLE`, `PROPERTY`, `SERVICE`, and `HOME`, but `BLOG` and `ARTICLE` fell through to `default` (emitting only `Organization`).
3. **Sitemap Omitted Blogs:** `app/sitemap.ts` (Surface 2: Tenant Storefront) included `marketplaceListings` products but excluded published `Blog` articles.
4. **No RSS Feed:** No `/blog/rss.xml` feed existed for syndication or feed readers.

---

## 2. Implemented SEO Upgrades

- **Article & NewsArticle JSON-LD (`lib/seo/structured-data.ts`):** Added `buildArticleSchema()` emitting `BlogPosting` (or `NewsArticle` when `articleType === "NEWS"`) with `headline`, `description`, `image`, `datePublished`, `dateModified`, `mainEntityOfPage`, `author`, and `publisher`.
- **Dynamic Article Metadata & JSON-LD Injection:** Both `app/site/[slug]/blog/listings/[id]/page.tsx` and `app/site/[slug]/companyprofile/blog/[id]/page.tsx` now implement `generateMetadata()` via `SEOService.generate()` and render `<script type="application/ld+json">` tags.
- **Tenant Sitemap Blog Coverage (`app/sitemap.ts`):** Surface 2 now queries `PUBLISHED`, non-deleted, `PUBLIC` `Blog` records for the tenant and emits `/blog/listings/${slug || id}` entries.
- **RSS 2.0 Feed (`app/site/[slug]/blog/rss.xml/route.ts`):** Dynamically generates valid, XML-escaped RSS 2.0 feeds per tenant, respecting custom domains and subdomains.

