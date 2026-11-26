# ADMINISTRATION SPECIFICATION: `consultancy@v1` — Executive Advisory & Business Coaching

**Date:** 2026-11-26  
**Business Category:** Executive Consulting & Coaching (`consultant-coach`)  
**Administration Score:** **79 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Present authority credentials, advisory/speaking services, consultation packages, calendar booking, paid/deposit consultations, and client/engagement management (NOT reduced to a static portfolio).
2. **Owner Management Scope:** Services, packages & speaking topics CRUD; Calendar & availability; Leads/enquiries & client records; Invoices, payments & engagement history
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Consultation bookings & pipeline, Revenue by service/package).
4. **Staff Management Scope:** Advisor/associate: assigned client engagements & schedules (confidentiality-scoped)
5. **Customer Public Interaction:** Landing -> Services/Topics/Programmes -> Consultation or Engagement Detail -> Book Slot or Submit Engagement Request -> Payment/Deposit (if paid) -> Confirmation & Client History
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`consultant-coach`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`ConsultancyLayout`) and `14` sub-routes under `/site/[slug]/consultant`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`consultant-coach`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Customer can book a consultation or submit a structured engagement request; payment/booking persists to admin & customer account with strict confidentiality.
