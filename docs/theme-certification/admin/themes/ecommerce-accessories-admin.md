# ADMINISTRATION SPECIFICATION: `ecommerce-accessories@v1` — Auto Accessories & Parts

**Date:** 2026-11-26  
**Business Category:** Automotive Commerce (Parts & Accessories) (`automotive-store`)  
**Administration Score:** **82 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Sell automotive parts, spares, and accessories with vehicle compatibility, stock control, cart, checkout, payment, and order fulfillment (distinct from vehicle showcase).
2. **Owner Management Scope:** Parts/product CRUD & SKU inventory; Order & fulfillment management; Payment settings; Promotions & returns
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Sales revenue, Low-stock alerts, Order fulfillment SLA).
4. **Staff Management Scope:** Order packing/dispatch; POS counter sales; Stock updates
5. **Customer Public Interaction:** Landing -> Parts Catalogue & Vehicle Compatibility Filter -> Part Detail -> Add to Cart -> Checkout & Delivery -> Verified Payment -> Order Confirmation & Tracking
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`automotive-store`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`EcommerceAccessoriesLayout`) and `15` sub-routes under `/site/[slug]/automotiveecommerce`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`automotive-store`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - CRIT-004 (P0 Advisory — Shared w/ Ghuba): TillPaymentService.adminConfirmPayment/rejectPayment missing order.companyId check.

12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Customer completes full parts purchase with server-verified payment, stock decrement, receipt, and tenant-isolated order management.
