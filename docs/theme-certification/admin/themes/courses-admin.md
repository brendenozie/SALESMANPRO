# ADMINISTRATION SPECIFICATION: `courses@v1` — Online Academy & Courses (Layout 1)

**Date:** 2026-11-26  
**Business Category:** Courses, Academies & Online Learning (`online-courses`)  
**Administration Score:** **68 / 100**  
**Status:** **BLOCKED — CRITICAL FAILURE**

1. **Business Operated:** Deliver structured online courses with curriculum modules, video/document lessons, free/paid enrollment, server-enforced entitlement, progress tracking, and certificates.
2. **Owner Management Scope:** Course & module/lesson CRUD; Video/material upload; Pricing, coupons & complimentary grants; Student enrollment management; Completion & revenue reports
3. **Administrator Management Scope:** Store configuration, publishing, pricing/availability, orders/bookings/enrolments, customer & staff management, and reporting (Enrollments by course, Completion rates, Course revenue).
4. **Staff Management Scope:** Instructor: course curriculum editing, assignment grading, student Q&A
5. **Customer Public Interaction:** Landing -> Course Catalogue & Subjects -> Course Detail (Syllabus, Instructor, Price) -> Enrol (Free) or Checkout (Paid) -> Lesson Player & Progress Tracking -> Completion & Certificate
6. **Admin-Configured Data:** Branding/hero, catalogue/services/events/courses/units, pricing, stock/capacity/availability, payment & shipping settings, promotions.
7. **Database Models Involved:** `Company`, `User`, `MarketplaceListings`/`Product`, `CustomerOrder`, `Payment`, plus vertical-specific Prisma models (`online-courses`).
8. **Public Storefront Consumers:** `/site/[slug]/` (`CoursesLayout`) and `16` sub-routes under `/site/[slug]/courses`.
9. **Required Business Workflows:** Admin create -> validate -> persist -> publish -> public storefront render -> customer transaction -> admin operational reporting.
10. **Currently Implemented:** Dedicated vertical routing via `lib/vertical-dashboard-resolver.ts` (`online-courses`), `/admin/[slug]/*` modules, and tenant-scoped APIs.
11. **Incomplete / Missing / Blockers:**
    - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
    - CRIT-005 (P0): GET /api/admin/courses/[id]/curriculum reads params.courseId (400 error) and omits companyId/enrollment scope.
    - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/educational-online-courses.
    - P0 Security/Functional Blocker: GET /api/admin/courses/[id]/curriculum reads params.courseId instead of params.id (400 error) and lacks companyId/enrollment check.
12. **Required Improvements:** Remediate Batch 1 P0 blockers (`REPAIR-AND-IMPROVEMENT-ROADMAP.md`), reconcile dead sidebar links in `constant/CATEGORY_MENUS.ts`, and verify admin-to-storefront parity end to end.
13. **Verification Criteria:** Student enrolls in free course without payment; paid course blocks lesson access until payment verified; progress & completion persist across sessions.
