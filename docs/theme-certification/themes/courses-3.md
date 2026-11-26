# THEME CERTIFICATION REPORT: `courses-3@v1` — Executive Bootcamp (Layout 3)

**Date:** 2026-11-26  
**Business Category:** Courses, Academies & Online Learning (`online-courses`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/CoursesLayout3`  
**Live Test Store:** `/site/3educational-online-courses` (Mount Moriah International School3)  
**Customer-Facing Score:** **75 / 100**  
**Administration Score:** **68 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Deliver structured online courses with curriculum modules, video/document lessons, free/paid enrollment, server-enforced entitlement, progress tracking, and certificates.
- **Primary Customer Journey:** Landing -> Course Catalogue & Subjects -> Course Detail (Syllabus, Instructor, Price) -> Enrol (Free) or Checkout (Paid) -> Lesson Player & Progress Tracking -> Completion & Certificate
- **Required Landing Elements:** Academy hero & CTA; Featured courses; Subject categories; Instructor highlights & student testimonials
- **Required Listing / Catalogue:** Searchable/filterable course catalogue by category, level, price (free vs paid), and instructor.
- **Required Detail Page:** Course overview, curriculum syllabus preview, instructor bio, duration, pricing, and Enrol / Buy Course CTA.
- **Required Transactions:** Free course instant enrollment; paid course checkout with server-verified payment (and scholarship/coupon benefits) before unlocking lessons.
- **Required Payments:** Server-authoritative pricing & payment verification; paid courses MUST NOT grant lesson video/file access prior to confirmed payment or authorized grant.
- **Required Booking / Enrolment:** Course enrollment record with status progression (ENROLLED -> IN_PROGRESS -> COMPLETED).
- **Required Content / Digital Delivery:** Entitlement-gated lesson videos, downloadable PDFs/materials, and completion certificates.
- **Required Customer Account:** Enrolled courses; Resume learning & progress %; Quiz/assignment submissions; Certificates & receipts
- **Expected Owner & Staff Operations:** Owner: Course & module/lesson CRUD, Video/material upload, Pricing, coupons & complimentary grants, Student enrollment management, Completion & revenue reports. Staff: Instructor: course curriculum editing, assignment grading, student Q&A.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/3educational-online-courses` mapped in MongoDB (listings=0, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (16 files, buildUrl=true, placeholders=true).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 16 routes under `/site/[slug]/courses`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Courses, Academies & Online Learning benchmark |
| Transaction, booking, enrolment or access | 15 | 12 | Core backend wired |
| Payments & financial correctness | 10 | 7 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 4 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 3 | Static overflow-x-clip verified |
| **Total** | **100** | **75** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
  - CRIT-005 (P0): GET /api/admin/courses/[id]/curriculum reads params.courseId (400 error) and omits companyId/enrollment scope.
- **Known Limitations:**
  - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
  - P0 Security/Functional Blocker: GET /api/admin/courses/[id]/curriculum reads params.courseId instead of params.id (400 error) and lacks companyId/enrollment check.
- **Acceptance Criteria:** Student enrolls in free course without payment; paid course blocks lesson access until payment verified; progress & completion persist across sessions.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/3educational-online-courses`.
