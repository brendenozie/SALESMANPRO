# ADMINISTRATION SPECIFICATION: `healthcare@v1` — Medical Clinic & Health Center

**Date:** 2026-11-26  
**Business Category:** Healthcare & Clinics (`healthcare-clinics`)  
**Administration Score:** **81 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Enable patients to discover clinic departments, services, and doctors, book conflict-free appointments, and access strictly privacy-protected patient records and billing.
2. **Owner Management Scope:** Clinic profile & departments; Doctors & staff schedules; Services & consultation fees; Patient registry & appointments; Billing & clinic reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Appointment volume, Practitioner utilization, Clinic billing revenue).
4. **Staff Management Scope:** Doctor: assigned patients, visit notes, diagnoses, prescriptions only; Receptionist: appointment scheduling & check-in
5. **Customer Public Interaction:** Landing -> Departments/Doctors/Services -> Select Practitioner & Available Slot -> Book Appointment -> Confirmation -> Patient Portal (Appointments, Invoices, Prescriptions)
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`healthcare-clinics`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`HealthcareLayout`) and `20` sub-routes under `/site/[slug]/healthcare`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`healthcare-clinics`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Booked slots cannot be double-booked; patient medical/billing data is strictly isolated by patient & tenant; zero public exposure of patient records.
