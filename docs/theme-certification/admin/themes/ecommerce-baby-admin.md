# ADMINISTRATION SPECIFICATION: `ecommerce-baby@v1` — Baby & Toddler Boutique

**Date:** 2026-11-26  
**Business Category:** Conventional E-Commerce Store (`ecommerce`)  
**Administration Score:** **82 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Operate a full online retail shop for Baby & Toddler Boutique with product discovery, variants, stock control, cart, checkout, verified payment, receipts, and order management.
2. **Owner Management Scope:** Products, categories, variants & inventory CRUD; Order processing & fulfillment; POS & cashier sessions; Payment & shipping settings; Promotions & coupons; Customers & reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Sales revenue, Top products, Inventory valuation & low stock, Order conversion).
4. **Staff Management Scope:** Cashier: POS sales; Fulfillment staff: order packing/dispatch; Inventory clerk: stock adjustments
5. **Customer Public Interaction:** Landing -> Category/Search/Filter -> Product Detail (Variants, Stock, Price) -> Add to Cart -> Checkout & Delivery/Collection -> Verified Payment -> Order Confirmation, Receipt & Account History
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`ecommerce`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`EcommerceBabyLayout`) and `15` sub-routes under `/site/[slug]/babyecommerce`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`ecommerce`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - CRIT-004 (P0 Advisory — Shared w/ Ghuba): TillPaymentService.adminConfirmPayment/rejectPayment missing order.companyId check.
    - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/baby-duka.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Customer completes end-to-end purchase with real DB products, verified payment, stock update, persisted order history, and tenant-isolated admin fulfillment.
