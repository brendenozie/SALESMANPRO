# ADMINISTRATION SPECIFICATION: `automotive-2@v1` — Luxury Motors Dealership (Layout 2)

**Date:** 2026-11-26  
**Business Category:** Automotive Showcase & Vehicle Discovery (`automotive-2`)  
**Administration Score:** **80 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Present vehicles professionally so buyers can discover, filter, inspect specs/mileage/condition, enquire, and schedule viewings or test drives (NOT a generic shopping cart).
2. **Owner Management Scope:** Vehicle inventory CRUD & specs; Publication status (available/reserved/sold); Enquiries & leads management; Test-drive/viewing schedule; Salesperson assignment
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Inventory turnover, Lead-to-viewing conversion, Salesperson pipeline).
4. **Staff Management Scope:** Assigned leads follow-up; Test-drive check-in; Vehicle listing updates (role-scoped)
5. **Customer Public Interaction:** Landing -> Vehicle Categories/Search & Filters -> Vehicle Detail (Specs, Gallery, Condition, Mileage, Transmission, Fuel) -> Enquire / Schedule Test Drive or Viewing -> Dealer Confirmation -> Customer Enquiry History
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`automotive-2`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`Automotive2Layout`) and `17` sub-routes under `/site/[slug]/automotive`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`automotive-2`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - generateMetadata() on automotive/listings/[id]/page.tsx passes siteType: 'GHUBA' instead of 'TENANT_STORE'.
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Customer can discover a vehicle, inspect real DB specs, submit an enquiry or book a test drive, see it persisted in DB & profile, and dealer admin can manage it with strict tenant isolation.
