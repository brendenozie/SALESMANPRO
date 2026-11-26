# ADMINISTRATION SPECIFICATION: `nonprofit@v1` — Charity, Foundation & NGO

**Date:** 2026-11-26  
**Business Category:** Non-Profit & Charity Organizations (`nonprofit-community`)  
**Administration Score:** **79 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Communicate mission and impact, run fundraising campaigns with live progress targets, accept verified donations with receipts, and manage volunteers.
2. **Owner Management Scope:** Org profile & impact metrics; Campaigns & targets CRUD; Donations & donor directory; Volunteer management; Campaign financial reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Total funds raised by campaign, Donor retention, Volunteer hours).
4. **Staff Management Scope:** Coordinator: campaign updates & volunteer scheduling
5. **Customer Public Interaction:** Landing -> Campaigns & Impact Programs -> Campaign Detail (Target vs Raised) -> Select Donation Amount -> Verified Payment -> Donation Receipt & Impact History
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`nonprofit-community`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`NonprofitLayout`) and `20` sub-routes under `/site/[slug]/nonprofit`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`nonprofit-community`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.

12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin creates campaign -> appears on storefront -> donor completes verified test donation -> campaign total & donor record update accurately.
