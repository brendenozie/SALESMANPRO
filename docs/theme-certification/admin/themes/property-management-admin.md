# ADMINISTRATION SPECIFICATION: `property-management@v1` — Property Asset & Tenancy Management

**Date:** 2026-11-26  
**Business Category:** Property Management & Tenancy Operations (`property-management`)  
**Administration Score:** **80 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Manage buildings, units, landlords/owners, tenants, leases, rent schedules, invoices, rent payments, arrears, and maintenance requests (distinct from brokerage listings).
2. **Owner Management Scope:** Buildings & units CRUD; Tenants & leases management; Rent schedules, invoices & arrears; Maintenance tickets & inspections; Occupancy & owner reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Occupancy rate, Rent collection vs arrears, Maintenance SLA).
4. **Staff Management Scope:** Caretaker/technician: assigned maintenance jobs; Property officer: inspections & tenant onboarding
5. **Customer Public Interaction:** Public Vacancy & Management Portal -> Unit/Property Inquiry or Tenant Portal Login -> Lease Details, Rent Invoices, Rent Payment, Maintenance Ticket Submission -> Admin Lease/Rent/Maintenance Management
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`property-management`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`PropertyManagementLayout`) and `16` sub-routes under `/site/[slug]/propertymanagement`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`property-management`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Admin configures units/tenants/leases/rent; vacant units reflect on public storefront; tenant can pay rent/log maintenance; strict tenant isolation.
