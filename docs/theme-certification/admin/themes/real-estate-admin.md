# ADMINISTRATION SPECIFICATION: `real-estate@v1` — Luxury Properties & Realty

**Date:** 2026-11-26  
**Business Category:** Real Estate & Property Discovery (`real-estate`)  
**Administration Score:** **80 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Showcase sale and rental properties with location, bedrooms/bathrooms, area, galleries, agent details, enquiries, and viewing scheduling (distinct from tenancy/property management).
2. **Owner Management Scope:** Property listings CRUD & publish status; Agent management; Leads/enquiries & showings calendar; Offers & contracts
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Listing views & enquiries, Showings-to-offer conversion, Agent performance).
4. **Staff Management Scope:** Agent: assigned listings, viewing schedules, lead follow-up
5. **Customer Public Interaction:** Landing -> Sale/Rent Search & Filters -> Property Detail (Gallery, Specs, Map/Location, Agent) -> Save Property / Submit Enquiry / Schedule Viewing -> Agent Follow-Up
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`real-estate`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`RealEstateLayout`) and `16` sub-routes under `/site/[slug]/realestate`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`real-estate`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/real-estate.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Customer filters sale/rent properties, opens real DB detail page, schedules a viewing or submits an enquiry, and admin/agent sees it scoped to their tenant.
