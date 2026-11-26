# THEME CERTIFICATION REPORT: `school@v1` — School & Institutional Portal (v1)

**Date:** 2026-11-26  
**Business Category:** Schools & Education Management (`school-management`)  
**Audit Depth:** Very Extensive  
**Shell Layout:** `components/site/layouts/CoursesLayout`  
**Live Test Store:** `/site/school-portal-demo` (Greenfield Academy Portal)  
**Customer-Facing Score:** **66 / 100**  
**Administration Score:** **60 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Operate a physical/institutional school portal covering admissions, student/parent/teacher portals, classes, timetables, attendance, exams, report cards, and fee management (NOT a self-serve course shop).
- **Primary Customer Journey:** School Public Portal (Identity, Admissions, Notices) -> Role-Specific Login -> Student/Parent/Teacher/Admin Portals -> Attendance, Assignments, Grades, Fees & Receipts
- **Required Landing Elements:** School identity, motto & hero; Admissions CTA; Academic programmes & departments; Notices/events & school contact
- **Required Listing / Catalogue:** Public academic programmes, departments, admissions info, and school announcements (not generic ecommerce product cards).
- **Required Detail Page:** Programme/department details, admissions requirements, fee structure overview, and enquiry/application CTA.
- **Required Transactions:** Admissions application, student fee invoicing, fee payment (e.g. M-Pesa STK/bank), and official fee receipt.
- **Required Payments:** Fee payment initiation and server-side verification mapped to specific student fee ledger.
- **Required Booking / Enrolment:** Admissions workflow and class/stream student enrollment by school leadership.
- **Required Content / Digital Delivery:** Report cards, fee statements, receipts, timetables, and learning handouts.
- **Required Customer Account:** Parent portal (authorized children only); Student portal (timetable, assignments, grades, attendance); Fee balance & receipts
- **Expected Owner & Staff Operations:** Owner: Academic years/terms, Admissions & student records, Parent/guardian linking, Teachers, classes, streams & subjects, Timetables, exams & report cards, Fee structures, invoices & payments, Transport, library, hostel & welfare. Staff: Teacher: assigned classes only (attendance, lesson plans, assignments, grading), Driver: assigned transport routes, Bursar/accountant: fee collection.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/school-portal-demo`
- **HTTP Status:** `200` | **Page Title:** `Greenfield Academy Portal — Official Storefront`
- **Hero Present:** `true` | **H1:** `None detected` | **CTA Links:** `14`
- **Images:** `0` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`27093ms`, FCP=`27478ms`, LCP=`27478ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `3` | **Failed Requests:** `2`
- **Unauthenticated `/admin/school-portal-demo` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Fschool-portal-demo`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/school_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/school_v1-desktop.png)

**Observed Console Errors (Sample):**
- `Failed to load resource: the server responded with a status of 404 (Not Found)`
- `%o  %s ReferenceError: CalendarIcon is not defined     at LatestEventsSection (webpack-internal:///(app-pages-browser)/./components/site/layouts/CoursesLayout/body/components/PopularBlogsSection/index.tsx:202:141)     at`
- `Failed to load resource: the server responded with a status of 404 (Not Found)`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 6 | Shares CoursesLayout shell |
| Landing page & discovery | 8 | 4 | HTTP 200, hero=true, runtimeCrash=true |
| Listings, catalogue & detail pages | 12 | 10 | 16 routes under `/site/[slug]/courses`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 9 | Evaluated against Schools & Education Management benchmark |
| Transaction, booking, enrolment or access | 15 | 12 | Core backend wired |
| Payments & financial correctness | 10 | 7 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 4 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 3 | Mobile overflow=false, CLS=0 |
| **Total** | **100** | **66** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
  - CRIT-003 (P0): GET /api/admin/dashboard/parent/[slug]?userId=... exposes any parent's children's academic/attendance data (IDOR).
  - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/school-portal-demo.
- **Known Limitations:**
  - P0 Security Blocker: GET /api/admin/dashboard/parent/[slug]?userId=... trusts query userId without checking session ownership or tenant scope; School template shares CoursesLayout shell rather than a dedicated institutional shell.
- **Acceptance Criteria:** Strict role isolation (Admin/Teacher/Parent/Student); parent sees ONLY their own children; fee payment updates student ledger; admissions & academic records persist per tenant.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/school-portal-demo`.
