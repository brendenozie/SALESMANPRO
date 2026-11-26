# ADMINISTRATION SPECIFICATION: `fitness@v1` — Gym, Fitness & Personal Training

**Date:** 2026-11-26  
**Business Category:** Gyms, Fitness & Wellness (`fitness-wellness`)  
**Administration Score:** **81 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Sell gym memberships, personal training packages, and class bookings with membership activation/expiry, trainer schedules, and attendance tracking.
2. **Owner Management Scope:** Membership plans & pricing; Class schedules & capacity; Trainers & staff schedules; Member directory, attendance & expiry reminders; Revenue reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Active/expiring memberships, Class attendance, Recurring membership revenue).
4. **Staff Management Scope:** Trainer: assigned classes & member attendance; Front desk: member check-in
5. **Customer Public Interaction:** Landing -> Membership Plans / Classes / Trainers -> Plan or Class Detail -> Join / Book -> Verified Payment -> Active Membership & Class Schedule in Account
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`fitness-wellness`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`FitnessLayout`) and `20` sub-routes under `/site/[slug]/fitness`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`fitness-wellness`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.

12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Customer joins membership -> verified payment activates membership -> admin sees active member & expiry -> customer sees status in profile.
