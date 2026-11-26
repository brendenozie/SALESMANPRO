# ADMINISTRATION SPECIFICATION: `saas@v1` — Cloud Software & Tech Platform

**Date:** 2026-11-26  
**Business Category:** SaaS & Cloud Software Platform (`saas`)  
**Administration Score:** **38 / 100**  
**Status:** **OPERATIONALLY INCOMPLETE (BLOCKED)**

1. **Business Operated:** Deliver a specialized SaaS & Cloud Software Platform storefront focused on professional identity, service/project/solution discovery, lead capture, and structured enquiries.
2. **Owner Management Scope:** Brand profile, hero & page content; Services/projects/case studies CRUD; Enquiries/leads CRM; Blog/news & SEO settings
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Enquiries & lead conversion, Traffic/engagement).
4. **Staff Management Scope:** Sales/account manager: lead follow-up & proposals
5. **Customer Public Interaction:** Landing -> Services / Projects / Listings Discovery -> Detail View -> Enquiry / Quote / Demo Request -> Confirmation & Admin Lead Follow-Up
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`saas`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`SaaSLayout`) and `14` sub-routes under `/site/[slug]/saas`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`saas`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - No live store seeded in MongoDB for this template.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Storefront displays real DB company profile & offerings; customer submits real DB-persisted enquiry (no fake alert/setTimeout); admin receives & manages lead.
