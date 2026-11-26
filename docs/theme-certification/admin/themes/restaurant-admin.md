# ADMINISTRATION SPECIFICATION: `restaurant@v1` — Bistro, Restaurant & Food Delivery

**Date:** 2026-11-26  
**Business Category:** Restaurants & Food Delivery (`restaurant-food-delivery`)  
**Administration Score:** **84 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Present live restaurant menus with modifiers/add-ons, availability toggles, delivery zones/pickup, table reservations, kitchen workflow, and order dispatch.
2. **Owner Management Scope:** Menu items, modifiers & availability toggles; Delivery zones & fees; Kitchen Display / order status workflow; Tables, areas & reservations; Ingredients & recipes; POS & thermal printers
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Daily sales & top dishes, Kitchen prep times, Ingredient stock consumption).
4. **Staff Management Scope:** Kitchen staff: prep status updates; Waiter/cashier: table POS & bill split; Driver: delivery dispatch
5. **Customer Public Interaction:** Landing -> Menu Categories & Availability -> Dish Detail (Sizes/Add-ons) -> Cart -> Delivery/Pickup Checkout -> Verified Payment -> Kitchen Prep -> Dispatch/Collection -> Order History
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`restaurant-food-delivery`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`RestaurantLayout`) and `18` sub-routes under `/site/[slug]/restaurent`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`restaurant-food-delivery`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - CRIT-004 (P0 Advisory — Shared w/ Ghuba): TillPaymentService.adminConfirmPayment/rejectPayment missing order.companyId check.

12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin marks item unavailable -> customer cannot order it; complete food order flows through payment, kitchen prep, and completion.
