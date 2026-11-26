# ADMINISTRATION SPECIFICATION: `ghuba@v1` — Ghuba Super App Ecosystem

**Date:** 2026-11-26  
**Business Category:** Marketplace Super-App (EXCLUDED — PROTECTED) (`uncategorized`)  
**Administration Score:** **EXCLUDED**  
**Status:** **EXCLUDED — PROTECTED**

1. **Business Operated:** Ghuba Marketplace multi-vendor super-app. Strictly excluded from all modifications, refactoring, and testing.
2. **Owner Management Scope:** EXCLUDED — PROTECTED
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (EXCLUDED — PROTECTED).
4. **Staff Management Scope:** EXCLUDED — PROTECTED
5. **Customer Public Interaction:** EXCLUDED — PROTECTED
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`uncategorized`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`GhubaLayout`) and `27` sub-routes under `/site/[slug]/ghuba`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`uncategorized`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - Strictly excluded under Section 2 Ghuba Protection Rule.
    - EXCLUDED — PROTECTED under Section 2 Ghuba Protection Rule.
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Zero modifications permitted under Section 2 Ghuba Protection Rule.
