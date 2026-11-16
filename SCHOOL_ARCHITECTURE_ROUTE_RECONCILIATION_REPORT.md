# PHASE 3 — SCHOOL MANAGEMENT ARCHITECTURE RECOVERY, ROUTE CONSOLIDATION & FEATURE RECONCILIATION REPORT

**System:** SalesmanPro Multi-Tenant School Management System (SMS)  
**Primary Regression Tenant:** Mount Moriah International School (`slug: educational-online-courses`, ID `683581bba1bdf6ca3624b530`)  
**Report Date:** 2026-11-16  

---

## 1. Original Architecture Inventory (`/admin/[slug]/...`)

Historically, SalesmanPro implemented tenant-specific school management under `/admin/[slug]/...`, where `app/admin/[slug]/page.tsx` resolves the user's role and renders the appropriate dashboard, and `constant/CATEGORY_MENUS.ts` builds the role-specific sidebar:

| Role | Entry Route | Dashboard Component | Dedicated Sub-Routes under `/admin/[slug]/` |
| :--- | :--- | :--- | :--- |
| **Principal / Headteacher / School Admin** | `/admin/[slug]` | `PrincipalDashboard` | `academic-levels`, `academic-terms`, `academic-years`, `activities`, `assignments`, `attendance`, `classes`, `classrooms`, `courses`, `departments`, `exam-categories`, `exams`, `fee`, `fee-expenses`, `fee-invoices`, `fee-items`, `fee-profit-loss`, `fee-structure`, `fee-transactions`, `grading-report-card`, `parents`, `results`, `school-events`, `school-reports`, `schoolAnnouncements`, `students`, `subjects`, `teachers`, `hostel-*`, `library-*`, `school-driver-*` |
| **Teacher / Educator** | `/admin/[slug]` | `TutorDashboard` | `teacherassignments`, `teacherattendance`, `teacherclasslist`, `teachergrades`, `teachermaterials`, `teacherschedule`, `teacherstudents`, `teachersubjectlist` |
| **Student (`STUDENT` / `SENIOR`)** | `/admin/[slug]` | `StudentDashboard` | `student-exams`, `studentassignments`, `studentclasses`, `studentgrades`, `studentschedule` (plus newly merged `student-portal`, `report-card/[studentId]`, `student-id/[studentId]`) |
| **Younger Pupil (`JUNIOR` / `Pupil`)** | `/admin/[slug]` | `PlaygroupDashboard` | `play`, `play/drawing`, `play/make-friends`, `play/puzzle-play`, `play/sing-along`, `play/story-time` |
| **Parent / Guardian (`PARENT`)** | `/admin/[slug]` | `ParentDashboard` | `parentchildren`, `parentgrades`, `parentmessages`, `parentresources` (plus newly merged `parent-portal`, `report-card/[studentId]`) |

---

## 2. New `/school` Architecture Inventory (Pre-Consolidation)

| Route / File | Source File | Purpose & Actual Implementation | Status |
| :--- | :--- | :--- | :--- |
| `/school/login.tsx`, `/school/signup.tsx` | `app/school/login.tsx`, `app/school/signup.tsx` | Legacy Pages-Router (`next/router`) prototypes; not routable App Router `page.tsx` files | **Obsolete** |
| `/school/[slug]/parent` | `app/school/[slug]/parent/page.tsx` + `ParentPortalClient.tsx` | **Real** SSR + interactive Parent Portal (NextAuth + `loginCode`/`phone` query auth, M-Pesa STK Push, Parent AI Assistant, Timetable, Fee Statements, CBC Grades) | **Merged to `/admin/[slug]/parent-portal` + compatibility redirect** |
| `/school/[slug]/student` | `app/school/[slug]/student/page.tsx` + `StudentPortalClient.tsx` | **Real** SSR + interactive Student Portal (NextAuth + `admissionNumber`/`loginCode` auth, Socratic AI Learning Companion, Timetable, Interactive Lessons, CBC Progress, Assignment Submission) | **Merged to `/admin/[slug]/student-portal` + compatibility redirect** |
| `/school/[slug]/student/play` | `app/school/[slug]/student/play/page.tsx` | Thin wrapper rendering `PlaygroupDashboard` with `basePath=/admin/${slug}/play` | **Redirected to `/admin/[slug]/play`** |
| `/school/[slug]/student/attendance` | `app/school/[slug]/student/attendance/page.tsx` | Client-only static mockup (30-day fake toggle + webcam capture) | **Redirected to `/admin/[slug]/student-portal`** |
| `/school/[slug]/student/courses` | `app/school/[slug]/student/courses/page.tsx` | Client-only static mockup (hardcoded `DIT 506 DESKTOP PHOTOGRAPHY`) | **Redirected to `/admin/[slug]/studentclasses`** |
| `/school/[slug]/student/dashboard` | `app/school/[slug]/student/dashboard/page.tsx` | Client-only static mockup (hardcoded GPA `[3.2..4.0]`) | **Redirected to `/admin/[slug]`** |
| `/school/[slug]/trainer/**` (6 pages) | `app/school/[slug]/trainer/{page,dashboard,courses,students,reports,initiatelecture}/page.tsx` | Client-only static mockups (`Total Units: 6`, broken `/lecturer/*` links) | **Redirected to `/admin/[slug]` / `/admin/[slug]/teacher*`** |
| `/school/[slug]/report-card/[studentId]` | `app/school/[slug]/report-card/[studentId]/page.tsx` | **Real** KICD/CBC Term Report Card generator (`generateCbcReportCard`) | **Moved to `/admin/[slug]/report-card/[studentId]` + redirect** |
| `/school/[slug]/report-card/class/[className]` | `app/school/[slug]/report-card/class/[className]/page.tsx` | **Real** Batch class CBC Report Card generator | **Moved to `/admin/[slug]/report-card/class/[className]` + redirect** |
| `/school/[slug]/student-id/[studentId]` | `app/school/[slug]/student-id/[studentId]/page.tsx` | **Real** QR/Barcode Student ID Gate Pass generator | **Moved to `/admin/[slug]/student-id/[studentId]` + redirect** |

---

## 3. Original vs. New Route Comparison & Explicit Route Mapping Table

| OLD ROUTE | NEW ROUTE | ACTION | REASON |
| :--- | :--- | :--- | :--- |
| `/school/[slug]/parent` | `/admin/[slug]/parent-portal` | **Merge & Compatibility Redirect** (preserves `?phone=&loginCode=`) | Preserves M-Pesa Direct Pay, Parent AI Assistant, Timetable, and CBC statements under canonical `/admin/[slug]/` while keeping SMS/WhatsApp deep links working. |
| `/school/[slug]/student` | `/admin/[slug]/student-portal` | **Merge & Compatibility Redirect** (preserves `?admissionNumber=&loginCode=`) | Preserves Socratic AI Learning Companion, Timetable, Interactive Lessons, and CBC Progress under canonical `/admin/[slug]/`. |
| `/school/[slug]/student/play` | `/admin/[slug]/play` | **Compatibility Redirect** | Canonical Pupil Play Hub (`drawing`, `make-friends`, `puzzle-play`, `sing-along`, `story-time`) already lives at `/admin/[slug]/play`. |
| `/school/[slug]/student/dashboard` | `/admin/[slug]` | **Compatibility Redirect** | `/school/[slug]/student/dashboard` was a hardcoded GPA mockup; `/admin/[slug]` renders live `StudentDashboard`. |
| `/school/[slug]/student/courses` | `/admin/[slug]/studentclasses` | **Compatibility Redirect** | `/school/[slug]/student/courses` was a hardcoded mockup; `/admin/[slug]/studentclasses` is live. |
| `/school/[slug]/student/attendance` | `/admin/[slug]/student-portal` | **Compatibility Redirect** | `/school/[slug]/student/attendance` was a local mockup; `/admin/[slug]/student-portal` renders real attendance records. |
| `/school/[slug]/trainer` & `/trainer/dashboard` | `/admin/[slug]` | **Compatibility Redirect** | Static lecturer mockups replaced by canonical `TutorDashboard` at `/admin/[slug]`. |
| `/school/[slug]/trainer/courses` | `/admin/[slug]/teachersubjectlist` | **Compatibility Redirect** | Canonical live teacher subjects page. |
| `/school/[slug]/trainer/students` | `/admin/[slug]/teacherstudents` | **Compatibility Redirect** | Canonical live teacher students page. |
| `/school/[slug]/trainer/reports` | `/admin/[slug]/teachergrades` | **Compatibility Redirect** | Canonical live teacher grades/reports page. |
| `/school/[slug]/trainer/initiatelecture` | `/admin/[slug]/teacherschedule` | **Compatibility Redirect** | Canonical live teacher schedule page. |
| `/school/[slug]/report-card/[studentId]` | `/admin/[slug]/report-card/[studentId]` | **Move & Compatibility Redirect** (preserves `?academicYear=&term=`) | Real CBC report card page consolidated under `/admin/[slug]/`. |
| `/school/[slug]/report-card/class/[className]` | `/admin/[slug]/report-card/class/[className]` | **Move & Compatibility Redirect** (preserves `?academicYear=&term=`) | Real batch CBC report card page consolidated under `/admin/[slug]/`. |
| `/school/[slug]/student-id/[studentId]` | `/admin/[slug]/student-id/[studentId]` | **Move & Compatibility Redirect** | Real Student ID card generator consolidated under `/admin/[slug]/`. |

---

## 4. Feature-by-Feature Reconciliation

| Feature | Original `/admin/[slug]` | `/school/[slug]` | Reconciliation Outcome |
| :--- | :--- | :--- | :--- |
| **Principal Dashboard** | `PrincipalDashboard` (live stats, events, announcements, quick links) | None | **Retained** as canonical at `/admin/[slug]`. |
| **Teacher Dashboard** | `TutorDashboard` + 8 `teacher*` subpages | Static `trainer/*` mockups | **Retained** `TutorDashboard`; redirected `trainer/*` mockups to `/admin/[slug]/teacher*`. |
| **Student Dashboard & Portal** | `StudentDashboard` (overview stats, assignments, courses, timetable, broken `href: '#'` quick links) | `StudentPortalClient` (AI Learning Companion, CBC progress, interactive lessons, fee clearance) | **Merged:** Fixed `StudentDashboard` quick links (`adminSlug` prop), mounted `StudentPortalClient` at `/admin/[slug]/student-portal`, and linked directly from `StudentDashboard` & `CATEGORY_MENUS.ts`. |
| **Parent Dashboard & Portal** | `ParentDashboard` (Family summary, `ChildSwitcher`, `SharedFamilyCalendar`, bug passing `companyId` as `adminSlug`) | `ParentPortalClient` (M-Pesa STK Push, Parent AI Assistant, Timetable, Fee Statements, CBC grades) | **Merged:** Fixed `adminSlug={slug}` in `app/admin/[slug]/page.tsx`, mounted `ParentPortalClient` at `/admin/[slug]/parent-portal`, and linked directly from `ParentDashboard` & `CATEGORY_MENUS.ts`. |
| **Pupil Play Hub** | `PlaygroupDashboard` + `/admin/[slug]/play/{drawing,make-friends,puzzle-play,sing-along,story-time}` | `/school/[slug]/student/play` wrapper | **Retained** `/admin/[slug]/play/*` as canonical; redirected `/school/[slug]/student/play`. |
| **CBC Report Cards & Student IDs** | `/admin/[slug]/grading-report-card` | `/school/[slug]/report-card/*` & `student-id/*` | **Merged** report-card & student-id routes into `/admin/[slug]/report-card/*` and `/admin/[slug]/student-id/*`. |

---

## 5. Site Login & Role-Based Authentication / Routing Reconciliation

### 5.1 Issues Discovered in Site Login & Destination Resolution
1. **`app/site/[slug]/courses/login/page.tsx` (Critical Bug Fixed):**
   - Previously, after `signIn("school-code-login", { loginCode })`, it redirected to hardcoded company IDs:
     `codeToSubmit.startsWith('1') ? '/admin/685018d708b38f9635fb3a03' : '/admin/685084cc4da288b5c3156e4a'`.
   - **Fixed:** Now fetches `/api/auth/session` to read `session.user.companySlug` (falling back to `storeFormData?.slug` from `StoreContext`) and routes dynamically to `/admin/${targetSlug}`.
2. **`lib/auth.ts` (`findUserByLoginCode`, Critical Bug Fixed):**
   - `parent` lookup omitted `Company` (`companyId`, `companySlug`), and `HeadTeacher` (`prisma.headTeacher`) was not checked.
   - **Fixed:** Added `headTeacher` lookup (`HEAD_TEACHER`) and included `Company: { select: { id: true, slug: true } }` on `parent` (`PARENT`).
3. **`lib/auth/destinationResolver.ts` (Critical Bugs Fixed):**
   - `resolveUserCompanySlug` did not query `prisma.parent` or `prisma.headTeacher`, causing `PARENT` / `HEAD_TEACHER` logins without a pre-populated `companySlug` to fall back to `"/school"` (404!).
   - `PRINCIPAL`, `JUNIOR`, and `SENIOR` were missing from Education Roles / `isAdminRoute` deep-link allow-list.
   - **Fixed:** Added `parent` and `headTeacher` lookups in `resolveUserCompanySlug`, added `PRINCIPAL`/`JUNIOR`/`SENIOR` to Education Roles and `isAdminRoute` (preserving cross-tenant `matchesSlug` checks), and changed the no-tenant fallback from `"/school"` to `"/dashboards"`.

---

## 6. API & Database Dependency Map

- **`app/api/school/...` Preserved:** `ai/command`, `assignments/submit`, `reports/bulk-zip`, `timetable`, `[slug]/parent-ai`, `[slug]/parent-portal`, `[slug]/student-ai`, `[slug]/student-portal` continue to power `ParentPortalClient`, `StudentPortalClient`, `TimetableScheduleView`, `ParentAIAssistant`, and `StudentLearningCompanion` without breaking any API contracts.
- **`app/api/admin/...` Preserved:** Dashboard aggregation endpoints (`/api/admin/dashboard/educator/[slug]`, `/student/[slug]`, `/parent/[slug]`) and school CRUD endpoints remain intact.
- **Shared Components:** `components/school/ParentPortalClient.tsx` and `components/school/StudentPortalClient.tsx` now serve the canonical `/admin/[slug]/parent-portal` and `/admin/[slug]/student-portal` routes.

---

## 7. Education Separation Preservation (`SCHOOL` vs `ONLINE_COURSES`)

- Verified that `SCHOOL` (`Mount Moriah International School`, `School Head`) continues to resolve to `PrincipalDashboard` (`school-management`), while `ONLINE_COURSES` (`Apex Digital Academy`, `online-courses-academy`) resolves to `EducationDashboardClient` (`online-courses`) and remains blocked (`403`) from `resolveSchoolActorContext`.

---

## 8. Regression Test Results

| Suite | Result | Verified Coverage |
| :--- | :--- | :--- |
| `tests/school-role-routing-reconciliation.test.ts` | **11 / 11 PASSED** | Verified `HEAD_TEACHER`, `PRINCIPAL`, `TEACHER`, `EDUCATOR`, `STUDENT`, `JUNIOR`, `SENIOR`, `PARENT` all route to `/admin/[slug]`, missing slug falls back to `/dashboards`, cross-tenant `preferredDestination` is blocked, and same-tenant deep links work. |
| `tests/education-separation-assurance.test.ts` | **5 / 5 PASSED** | Verified `SCHOOL` vs `ONLINE_COURSES` separation, `403` guard, AI Mascot capability isolation, and full LMS lifecycle. |
| `tests/milestone4-cbc-curriculum-engine.test.ts` | **18 / 18 PASSED** | Verified K-12 CBC curriculum engine & report card computation. |
| `tests/school-documents-pdf-system.test.ts` | **16 / 16 PASSED** | Verified Fee Invoices, Receipts, Report Cards, and Arrears Demand Notices. |

---

## 9. Remaining Issues & Recommendations

1. **Obsolete Static Files (`app/school/login.tsx`, `app/school/signup.tsx`):** These two Pages-Router `.tsx` files are not routable in App Router and can be removed in a cleanup commit once confirmed unused by external references.
2. **Broken Legacy Menu Links (`studentmessages`, `studentresources`):** In `constant/CATEGORY_MENUS.ts`, `Student` and `Pupil` menus reference `/admin/${adminSlug}/studentmessages` and `/admin/${adminSlug}/studentresources`, which do not yet have dedicated `page.tsx` routes under `app/admin/[slug]/` (unlike `parentmessages` and `parentresources`). Recommend wiring those two subpages or pointing them to `/admin/${adminSlug}/notifications` and `/admin/${adminSlug}/student-portal`.
3. **Production Deployment:** Commit and deploy these Phase 3 consolidation changes via the `.github/workflows/deploy.yml` pipeline so `161.97.149.171` serves the updated canonical `/admin/[slug]/parent-portal`, `/admin/[slug]/student-portal`, `/admin/[slug]/report-card/*`, and fixed `app/site/[slug]/courses/login` flow.
