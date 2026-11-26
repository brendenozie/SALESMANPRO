# ADMINISTRATION SPECIFICATION: `events@v1` — Event Ticketing & Experiences

**Date:** 2026-11-26  
**Business Category:** Events & Ticketing (`event-ticketing`)  
**Administration Score:** **58 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Showcase upcoming events, sell tiered tickets with capacity enforcement, verify payment server-side, issue unique QR tickets, and support staff check-in.
2. **Owner Management Scope:** Event CRUD & publishing; Ticket tiers, pricing & capacity config; Attendee & registration list; QR check-in scanner; Sales & attendance reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Ticket sales by tier, Attendance/check-in rate, Event revenue).
4. **Staff Management Scope:** Door check-in & QR validation; POS box-office ticket sales (authenticated staff only)
5. **Customer Public Interaction:** Landing -> Upcoming Events Discovery -> Event Detail (Date, Venue, Ticket Tiers) -> Select Tickets & Attendee Info -> Verified Payment -> QR Ticket Issuance -> Account Ticket Retrieval -> Staff Check-In
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`event-ticketing`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`EventsLayout`) and `15` sub-routes under `/site/[slug]/events`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`event-ticketing`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - CRIT-001 (P0): POST /api/events/checkout allows unauthenticated cash/pos to mark paid tickets PAID + unscoped ticketId.
    - CRIT-005 (P0): Broken adminSlug param & mass assignment in admin/company-events/[eventId] and company-check-in/[registrationId].
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
    - P0 Payment Integrity Blocker: POST /api/events/checkout allows unauthenticated public callers to pass paymentMethod='cash'/'card'/'pos' and immediately mark tickets PAID; ticket lookup does not enforce eventId/companyId match.
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin creates & publishes event with ticket tiers; customer buys ticket with verified payment; capacity updates atomically; customer retrieves QR ticket; staff validates check-in.
