# ADMINISTRATION SPECIFICATION: `services@v1` — Professional Agency & Service Provider

**Date:** 2026-11-26  
**Business Category:** Service Providers & Field Operations (`service-provider`)  
**Administration Score:** **79 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Present bookable services, staff/provider profiles, real business-hour slot availability, conflict-free appointment booking, job cards, and payments.
2. **Owner Management Scope:** Services, durations & add-ons CRUD; Staff/providers & working hours; Booking calendar & conflict rules; Job cards / garment processing stages; Queue/walk-ins & POS
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Bookings & utilization by staff, Service revenue, No-show/cancellation rate).
4. **Staff Management Scope:** Provider/barber/stylist: personal schedule, assigned bookings, job completion status
5. **Customer Public Interaction:** Landing -> Service Categories -> Service Detail -> Choose Provider, Date & Available Slot -> Book & Pay/Deposit -> Confirmation -> Booking History
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`service-provider`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`ServicesLayout`) and `16` sub-routes under `/site/[slug]/service-provider`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`service-provider`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin configures service & hours -> customer sees accurate slots -> conflicting booking is rejected -> booking persists to admin calendar & customer history.
