# ADMINISTRATION SPECIFICATION: `travel@v1` — Safari Expeditions & Travel Agency

**Date:** 2026-11-26  
**Business Category:** Travel, Tourism & Hospitality (`travel-tourism`)  
**Administration Score:** **81 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Showcase destinations, safari/tour packages, itineraries, departure dates, and availability, supporting full reservation, deposit/full payment, and booking management.
2. **Owner Management Scope:** Destinations & tour packages CRUD; Departures & availability; Customer reservations & payment tracking; Tour reviews & reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Bookings by destination/package, Revenue & pending balances).
4. **Staff Management Scope:** Travel agent: reservation follow-up & itinerary coordination
5. **Customer Public Interaction:** Landing -> Destinations & Tour Packages -> Package Detail (Itinerary, Dates, Pricing, Guest Count) -> Reserve Package -> Verified Payment -> Booking Confirmation & Itinerary
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`travel-tourism`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`TravelLayout`) and `17` sub-routes under `/site/[slug]/travel`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`travel-tourism`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin creates package/departure -> appears on storefront -> customer reserves & pays -> verified payment confirms booking in DB & admin.
