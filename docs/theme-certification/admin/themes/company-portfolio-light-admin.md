# ADMINISTRATION SPECIFICATION: `company-portfolio-light@v1` — Corporate Enterprise Portfolio (Light)

**Date:** 2026-11-26  
**Business Category:** Corporate Enterprise Portfolio (Light) (`uncategorized`)  
**Administration Score:** **72 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Deliver a specialized Corporate Enterprise Portfolio (Light) storefront focused on professional identity, service/project/solution discovery, lead capture, and structured enquiries.
2. **Owner Management Scope:** Brand profile, hero & page content; Services/projects/case studies CRUD; Enquiries/leads CRM; Blog/news & SEO settings
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Enquiries & lead conversion, Traffic/engagement).
4. **Staff Management Scope:** Sales/account manager: lead follow-up & proposals
5. **Customer Public Interaction:** Landing -> Services / Projects / Listings Discovery -> Detail View -> Enquiry / Quote / Demo Request -> Confirmation & Admin Lead Follow-Up
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`uncategorized`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`CompanyPortfolioLightLayout`) and `16` sub-routes under `/site/[slug]/companyprofilelight`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`uncategorized`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
    - resolveVerticalTaxonomy() falls through to 'uncategorized' when invoked with template category/variant.
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Storefront displays real DB company profile & offerings; customer submits real DB-persisted enquiry (no fake alert/setTimeout); admin receives & manages lead.
