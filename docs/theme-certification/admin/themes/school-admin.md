# ADMINISTRATION SPECIFICATION: `school@v1` — School & Institutional Portal (v1)

**Date:** 2026-11-26  
**Business Category:** Schools & Education Management (`school-management`)  
**Administration Score:** **60 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Operate a physical/institutional school portal covering admissions, student/parent/teacher portals, classes, timetables, attendance, exams, report cards, and fee management (NOT a self-serve course shop).
2. **Owner Management Scope:** Academic years/terms; Admissions & student records; Parent/guardian linking; Teachers, classes, streams & subjects; Timetables, exams & report cards; Fee structures, invoices & payments; Transport, library, hostel & welfare
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Fee collection & arrears, Attendance analytics, Exam performance & report cards).
4. **Staff Management Scope:** Teacher: assigned classes only (attendance, lesson plans, assignments, grading); Driver: assigned transport routes; Bursar/accountant: fee collection
5. **Customer Public Interaction:** School Public Portal (Identity, Admissions, Notices) -> Role-Specific Login -> Student/Parent/Teacher/Admin Portals -> Attendance, Assignments, Grades, Fees & Receipts
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`school-management`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`CoursesLayout`) and `16` sub-routes under `/site/[slug]/courses`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`school-management`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - CRIT-003 (P0): GET /api/admin/dashboard/parent/[slug]?userId=... exposes any parent's children's academic/attendance data (IDOR).
    - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/school-portal-demo.
    - P0 Security Blocker: GET /api/admin/dashboard/parent/[slug]?userId=... trusts query userId without checking session ownership or tenant scope; School template shares CoursesLayout shell rather than a dedicated institutional shell.
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Strict role isolation (Admin/Teacher/Parent/Student); parent sees ONLY their own children; fee payment updates student ledger; admissions & academic records persist per tenant.
