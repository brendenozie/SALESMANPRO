# ADMINISTRATION SPECIFICATION: `blog@v1` — Digital Magazine & Editorial Blog

**Date:** 2026-11-26  
**Business Category:** Blog & Digital Publishing (`blog-content`)  
**Administration Score:** **79 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Publish articles, podcasts, categories, and author profiles with draft/publish/schedule controls, SEO metadata, search, and newsletter subscriptions.
2. **Owner Management Scope:** Posts CRUD, drafts, publish/unpublish & scheduling; Categories, tags & authors; SEO metadata; Comments moderation; Newsletter subscribers & campaigns
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Article views, Subscriber growth, Top categories).
4. **Staff Management Scope:** Writer/contributor: draft & submit posts; Editor: publish & moderate
5. **Customer Public Interaction:** Landing -> Featured & Latest Articles / Categories / Search -> Article Detail (or Podcast Player) -> Newsletter Subscribe / Save / Comment
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`blog-content`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`BlogLayout`) and `19` sub-routes under `/site/[slug]/blog`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`blog-content`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.

12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin publishes/edits/unpublishes article -> public blog reflects changes immediately without stale cache.
