# ADMINISTRATION SPECIFICATION: `delivery@v1` — Courier & Express Logistics

**Date:** 2026-11-26  
**Business Category:** Logistics & Delivery Services (`logistics`)  
**Administration Score:** **79 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Enable customers to request pickups/shipments, calculate delivery charges, track shipments in real time, and let admins dispatch drivers/fleet with proof of delivery.
2. **Owner Management Scope:** Shipment & delivery requests queue; Drivers & fleet management; Dispatch & route assignments; Delivery zones & pricing; Failed delivery & POD tracking
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (On-time delivery rate, Driver utilization, Delivery revenue).
4. **Staff Management Scope:** Driver: assigned routes/deliveries, status transitions, POD capture
5. **Customer Public Interaction:** Landing -> Request Delivery (Pickup/Drop-off, Package Details) -> Quote & Payment -> Tracking Code Issued -> Live Shipment Tracking -> Proof of Delivery
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`logistics`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`DeliveryLayout`) and `18` sub-routes under `/site/[slug]/logistics`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`logistics`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Customer creates delivery request -> receives tracking ID -> admin assigns driver -> status updates reflect on public tracking page.
