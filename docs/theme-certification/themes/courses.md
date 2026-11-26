# THEME CERTIFICATION REPORT: `courses@v1` — Online Academy & Courses (Layout 1)

**Date:** 2026-11-26  
**Business Category:** Courses, Academies & Online Learning (`online-courses`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/CoursesLayout`  
**Live Test Store:** `/site/educational-online-courses` (Mount Moriah International School)  
**Customer-Facing Score:** **73 / 100**  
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
- **Tested URL:** `http://127.0.0.1:3000/site/educational-online-courses`
- **HTTP Status:** `200` | **Page Title:** `Mount Moriah International School — Unlock Your Potential`
- **Hero Present:** `true` | **H1:** `None detected` | **CTA Links:** `19`
- **Images:** `1` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`7428ms`, FCP=`8830ms`, LCP=`8830ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `6` | **Failed Requests:** `3`
- **Unauthenticated `/admin/educational-online-courses` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Feducational-online-courses`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/courses_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/courses_v1-desktop.png)

**Observed Console Errors (Sample):**
- `Failed to load resource: the server responded with a status of 404 (Not Found)`
- `Encountered two children with the same key, `%s`. Keys should be unique so that components maintain their identity across updates. Non-unique keys may cause children to be duplicated and/or omitted — the behavior is unsu`
- `Encountered two children with the same key, `%s`. Keys should be unique so that components maintain their identity across updates. Non-unique keys may cause children to be duplicated and/or omitted — the behavior is unsu`
- `%o  %s ReferenceError: CalendarIcon is not defined     at LatestEventsSection (webpack-internal:///(app-pages-browser)/./components/site/layouts/CoursesLayout/body/components/PopularBlogsSection/index.tsx:202:141)     at`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 4 | HTTP 200, hero=true, runtimeCrash=true |
| Listings, catalogue & detail pages | 12 | 10 | 16 routes under `/site/[slug]/courses`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Courses, Academies & Online Learning benchmark |
| Transaction, booking, enrolment or access | 15 | 12 | Core backend wired |
| Payments & financial correctness | 10 | 7 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 4 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 3 | Mobile overflow=false, CLS=0 |
| **Total** | **100** | **73** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
  - CRIT-005 (P0): GET /api/admin/courses/[id]/curriculum reads params.courseId (400 error) and omits companyId/enrollment scope.
  - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/educational-online-courses.
- **Known Limitations:**
  - P0 Security/Functional Blocker: GET /api/admin/courses/[id]/curriculum reads params.courseId instead of params.id (400 error) and lacks companyId/enrollment check.
- **Acceptance Criteria:** Student enrolls in free course without payment; paid course blocks lesson access until payment verified; progress & completion persist across sessions.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/educational-online-courses`.
