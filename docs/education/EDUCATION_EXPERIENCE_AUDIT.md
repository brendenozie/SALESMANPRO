# Comprehensive Education Experience Audit
**Project:** SalesmanPro Education Platform  
**Scope:** Architectural, Functional, UX, Workflow, Security & Interaction Audit (`SCHOOL`, `ONLINE_COURSES`, `TRAINING_INSTITUTE`, `HYBRID`)  
**Audit Date:** 2026-11-16  
**Status:** Verified against live codebase (no production mutations performed)

---

## 1. Executive Summary

SalesmanPro's Education vertical has undergone an initial structural separation at the **tenant taxonomy and admin-shell level**:
- `EducationModel` (`SCHOOL`, `ONLINE_COURSES`, `TRAINING_INSTITUTE`, `HYBRID`) is defined in `prisma/schema.prisma` (`L5817–L5822`) and stored on `Company.educationModel` (`L351`).
- `resolveVerticalTaxonomy()` (`lib/vertical-dashboard-resolver.ts`) deterministically separates `school-management`, `online-courses`, `training-institute`, and `hybrid-education`.
- `assertEducationModel()` (`lib/education/educationModelGuard.ts`) enforces model boundaries on 6 LMS API routes (`course-modules`, `course-lessons`, `lms/progress`, `lms/certificates`), while `resolveSchoolActorContext()` (`lib/school/schoolAuthContext.ts:L139–L144`) blocks `ONLINE_COURSES` from School AI/operations.

**However, at the actual user-experience and end-to-end workflow level, the two products are NOT yet genuinely differentiated:**

1. **School Management (`SCHOOL`) is deep on backend & admin portals, but fragmented on role/menu routing and security:**
   - **Strong:** `StudentPortalClient` (`components/school/StudentPortalClient.tsx`), `ParentPortalClient` (`components/school/ParentPortalClient.tsx`), `cbcEngine.ts` (KICD 4-level EE/ME/AE/BE, 7 competencies, 8 values), `report-card/[studentId]`, `report-card/class/[className]`, `student-id/[studentId]`, `whatsappSchoolService.ts`, `schoolSmsService.ts`, `StudentLearningCompanionService`, and `SchoolOperationsService`.
   - **Critical Gaps:**
     - `AdminLayout.tsx` (`L187–L200`) routes `TEACHER` / `EDUCATOR` / `LECTURER` / `TUTOR` in `School Management` and `Hybrid Education` workspaces to `allCategoryMenus["School Head"]` instead of `allCategoryMenus.Teacher`, exposing principal/finance menus to teachers.
     - `GET /api/admin/students` (`app/api/admin/students/route.ts:L320`) and `GET /api/admin/attendance` (`app/api/admin/attendance/route.ts:L8`) lack `requireAuth` / `verifyAuth` and `requireTenant` enforcement; `GET /api/admin/students` without `companyId` returns all students across all tenants.
     - `POST /api/school/assignments/submit` (`app/api/school/assignments/submit/route.ts`) lacks session/actor verification.
     - `app/admin/[slug]/studentmessages/page.tsx:L30–L40` queries all `Announcement` rows for `companyId` without filtering by `audience`, potentially exposing `STAFF`-only notices to students.
     - `app/admin/[slug]/studentresources/page.tsx:L39–L49` falls back to returning all `courseMaterial` in the school when a student has 0 `CourseEnrollment` rows (common in K-12 where students are linked via `StudentAcademicLevel` + `Classroom`).

2. **Online Courses (`ONLINE_COURSES`) is a thin admin shell with no complete learner or instructor journey:**
   - **What exists:** `EducationDashboardClient.tsx` (admin KPIs via `getOnlineCoursesDashboardData()`), `CourseBuilderClient.tsx` (course/module/lesson CRUD), `app/api/lms/progress/route.ts`, `app/api/lms/certificates/route.ts`, and `MascotCapabilityRegistry` (`lms:manage_courses`).
   - **Critical Gaps:**
     - **Zero UI callers** exist for `/api/lms/progress` or `/api/lms/certificates` (`git grep` confirmed 0 matches in `app/` and `components/`).
     - **No dedicated Online Learner Dashboard or Course Player:** `app/admin/[slug]/page.tsx` (`L526–L563`) forces every `STUDENT`/`SENIOR`—even in `ONLINE_COURSES`—into the K-12 `StudentDashboard.tsx`, which calls `/api/admin/dashboard/student/[slug]` (`L47–L48` requires `StudentAcademicLevel`, returning `404` for online learners and falling back to hardcoded mock data `'Mathematics I'`, `'Physics Basics'`).
     - **No Online Course Instructor Dashboard:** `app/admin/[slug]/page.tsx` (`L663–L802`) forces `EDUCATOR`/`TUTOR`/`LECTURER` into K-12 `TutorDashboard.tsx` (with biometric/geofence shift clock-in, `/teacherattendance`, `/teachergrades`).
     - **Broken Storefront & Course Assignments:** `app/site/[slug]/courses/products/[id]/page.tsx` renders e-commerce `ProductDetail` (`MarketListing`) instead of `Course`; unused `CourseDetailView.tsx` has mock curriculum and dead `Enroll in Program` / `Watch Trailer` buttons; `app/admin/[slug]/course-assignments/page.tsx` (`L130–L199`) calls `/api/course-assignments` (missing `/admin/`) in a Server Component without host, causing `fetchError = true` and always rendering hardcoded sample data (`Algebra I`, `Hamlet`).
     - **Broken Sidebar Links:** `CATEGORY_MENUS.ts` (`L3866–L3868`) and `EducationDashboardClient.tsx` (`L88`) link `"Certificates & Grades"` to `/admin/[slug]/grading-report-card`, which is a K-12 Classroom + Term report card page.
     - **Zero Online Courses AI Assistants:** `resolveSchoolActorContext` rightly blocks `ONLINE_COURSES` (`403`), and `ai-studio/page.tsx` sets `isEducational = false` for `ONLINE_COURSES`, leaving online learners, instructors, and academy admins with no educational AI companion.

3. **Training Institute (`TRAINING_INSTITUTE`) & Hybrid (`HYBRID`):**
   - `TRAINING_INSTITUTE` shares `EducationDashboardClient` and has zero cohort/intake, workshop attendance, practical evaluation, or employer-linked training models.
   - `HYBRID` renders `HybridEducationDashboardClient` (a tab switcher between `PrincipalDashboard` and `EducationDashboardClient`), while `STUDENT` and `TEACHER` roles in `HYBRID` receive no hybrid-specific dashboard or cross-environment rules.

---

## 2. Architectural Findings

### 2.1 Education Model Resolution & Guarding
| Component | File | Current Behaviour | Assessment |
|---|---|---|---|
| Prisma Enum & Company Fields | `prisma/schema.prisma:L351-L352, L5817-L5822` | `EducationModel` (`SCHOOL`, `ONLINE_COURSES`, `TRAINING_INSTITUTE`, `HYBRID`), `educationModules String[]` | **Solid foundation.** |
| Taxonomy Resolver | `lib/vertical-dashboard-resolver.ts:L93-L235` | `resolveVerticalTaxonomy()` prioritizes explicit `company.educationModel`, then falls back to `templateId`, `categoryKey`, `variantLower`, `nameLower`. | **Solid**, verified by `tests/school-role-routing-reconciliation.test.ts` (11/11 pass) and `tests/education-separation-assurance.test.ts`. |
| Model Guard | `lib/education/educationModelGuard.ts` | `assertEducationModel()` throws 403 `EducationModelError` on disallowed models. | **Under-applied:** Only used in 6 LMS routes (`course-modules`, `course-lessons`, `lms/progress`, `lms/certificates`). Not applied to `courses`, `course-assignments`, `students`, `attendance`, `grading-report-card`, `student-portal`, or `parent-portal`. |
| Role Destination Resolver | `lib/auth/destinationResolver.ts` | Routes all education roles to `/admin/[slug]` with cross-tenant protection. | **Verified passing** (11/11 checks executed in this audit). |
| Dashboard Page Resolver | `app/admin/[slug]/page.tsx:L521-L962` | Branches on `userRole` (`JUNIOR`, `STUDENT`/`SENIOR`, `PARENT`, `educatorRoles`) **before** checking `taxonomy.educationModel`. | **Architectural flaw:** `STUDENT` and `TEACHER`/`TUTOR` bypass `educationModel` completely, forcing K-12 dashboards on `ONLINE_COURSES` and `TRAINING_INSTITUTE` users. |
| Sidebar Menu Resolver | `components/AdminLayout.tsx:L148-L206`, `constant/CATEGORY_MENUS.ts` | `STUDENT` always gets `allCategoryMenus.Student` (K-12 CBC Portal); `TEACHER` in `School Management` gets `allCategoryMenus["School Head"]`. | **Architectural flaw & permission leak:** Teachers see Principal/Finance menus; Online Learners see K-12 CBC menus. |

### 2.2 Database Schema Observations (`prisma/schema.prisma`)
- **School Management models present:** `AcademicYear`, `Term`, `HeadTeacher`, `Parent`, `Student`, `StudentAcademicLevel`, `Classroom`, `AcademicLevel`, `Educator`, `EducatorAcademicLevelAssignment`, `Course`, `CourseEducatorAssignment`, `CourseAcademicLevel`, `AttendanceRecord`, `StaffAttendanceRecord`, `StaffAttendanceAuditLog`, `ExamCategory`, `Exam`, `ExamQuestion`, `ExamSubmission`, `ExamAnswer`, `CourseAssignment`, `CourseAssignmentQuestion`, `AssignmentSubmission`, `AssignmentQuestionResponse`, `Grade`, `FeeItem`, `FeeStructure`, `FeeStructureItem`, `StudentFeeRecord`, `SchoolFeePaymentLink`, `Announcement`, `Activity`, `ActivityAttempt`.
- **Online Courses models present:** `Course` (`courseType: CourseType`, `isPublicStorefront`), `Module`, `Lesson`, `CourseMaterial`, `CourseEnrollment` (supports `studentId?`, `userId?`, `consumerId?`, `progress`, `lessonsCompleted`), `UserProgress`, `CourseCertificate`.
- **Missing schema models for complete experiences:**
  - **School Management:** `DisciplineRecord` / `WelfareRecord`, `StudentSubmissionResubmission` / `LatePolicy`, `ParentTeacherThread` / `StudentQuestion`, `LessonPlan` (structured DB model vs ad-hoc AI JSON).
  - **Online Courses:** `CourseReview` / `CourseRating`, `CourseDiscussion` / `LessonComment` / `QAThread`, `LiveSession` / `WebinarSchedule`, `LearningPath` / `CoursePrerequisite`, `CourseApprovalRequest` / `ModerationLog`, `LessonBookmark` / `LearnerNote`.
  - **Training Institute:** `TrainingCohort` / `Intake`, `WorkshopAttendance`, `PracticalEvaluation`, `AccreditationRecord`, `EmployerSponsor`.

---

## 3. Comprehensive Feature Inventory

| Feature | Education Model | User Role | Existing Implementation | Backend Status | Interaction Quality | Missing Capabilities | Recommendation |
|---|---|---|---|---|---|---|---|
| **Principal Command Center** | `SCHOOL`, `HYBRID` | Principal / Admin | `components/admin/PrincipalDashboard.tsx` | Partial (`getSchoolDashboardStats` live; `trendData` & `impactReport` partially hardcoded in `page.tsx:L710-L724`) | Clean cards & quick links; lacks drill-downs | Attendance concern drill-down, marking backlog, curriculum coverage, approval queue | Upgrade with live trend/drill-down APIs & actionable alerts |
| **Online Academy Dashboard** | `ONLINE_COURSES`, `TRAINING_INSTITUTE` | Academy Admin | `components/admin/EducationDashboardClient.tsx` | Live KPIs via `getOnlineCoursesDashboardData()`, fallback tasks hardcoded (`L181-L185`) | Good visual layout; quick links point to wrong K-12 routes (`/grading-report-card`, `/teachers`) | Course approval queue, completion/dropoff rates, certificate issuance stats, review moderation | Replace K-12 links with LMS routes; add completion & quality analytics |
| **Hybrid Education Switcher** | `HYBRID` | Admin | `components/admin/HybridEducationDashboardClient.tsx` | Combines `getOnlineCoursesDashboardData` + `getSchoolDashboardStats` | Simple 2-tab toggle | Role-aware hybrid views for students/teachers; explicit grade/attendance sync rules | Add hybrid learner/teacher views & explicit cross-model sync rules |
| **School Student Dashboard** | `SCHOOL` | Student | `components/admin/StudentDashboard.tsx` + `components/school/StudentPortalClient.tsx` | Split: `StudentDashboard` calls `/api/admin/dashboard/student/[slug]` (404 if no `StudentAcademicLevel`); `StudentPortalClient` is rich & live | `StudentDashboard` falls back to mock data; `StudentPortalClient` is comprehensive | Unified daily school-day home (today's bell schedule + due homework + teacher messages) | Merge/align `StudentDashboard` with `StudentPortalClient` data; remove mock fallback |
| **Playgroup / Early Learning** | `SCHOOL` | `JUNIOR` | `components/admin/PlaygroupDashboard.tsx` + `app/admin/[slug]/play/*` | Backed by `Activity` & `ActivityAttempt` + Web Audio chimes | Engaging, age-appropriate | Teacher/parent visibility into completed play milestones | Connect play milestones to CBC Pre-Primary reporting |
| **Online Learner Dashboard** | `ONLINE_COURSES` | Student / Learner | **None** (routed to K-12 `StudentDashboard.tsx` or fitness `MemberDashboardClient.tsx`) | `/api/lms/progress` & `/api/member/my-courses` exist (latter hardcodes `"fitness"`) | Broken/misrouted | Resume-learning card, enrolled courses grid, completion %, certificates earned, upcoming live sessions | Build dedicated `OnlineLearnerDashboard` + sidebar menu |
| **Course Player (LMS)** | `ONLINE_COURSES`, `HYBRID` | Learner | **None** for Online Courses (only fitness `MemberDashboardClient` exists) | `POST /api/lms/progress` exists & works, but has **0 UI callers** | Missing | Module/lesson sidebar, video/audio/text/download viewer, resume position, lesson quiz, mark complete | Build dedicated `/admin/[slug]/learn/[courseId]` & public player |
| **Course Discovery & Enrolment** | `ONLINE_COURSES` | Learner / Public | `app/site/[slug]/courses/products/[id]/page.tsx` renders `ProductDetail` (e-commerce); `CourseDetailView.tsx` unused | E-commerce `MarketListing` cart vs `CourseEnrollment` | Broken (`CourseDetailView` has mock curriculum & dead buttons) | Real `Course` catalog search/filter, prerequisites, instructor bio, 1-click free/paid enrolment | Wire public catalog & detail page to `Course` + `CourseEnrollment` |
| **Course Builder** | `ONLINE_COURSES`, `TRAINING_INSTITUTE`, `HYBRID` | Instructor / Admin | `app/admin/[slug]/course-builder/CourseBuilderClient.tsx` | Live (`courses`, `course-modules`, `course-lessons` APIs guarded by `assertEducationModel`) | Functional 3-pane builder | Quiz builder integration, resource attachments, learner preview, publish approval workflow | Add quiz/assignment linking, preview mode & approval state |
| **Course Assignments & Quizzes** | `ONLINE_COURSES`, `SCHOOL` | Instructor / Teacher | `app/admin/[slug]/course-assignments/page.tsx` | **Broken SSR fetch** (`fetch("/api/course-assignments")` throws, always renders sample `Algebra I`/`Hamlet` data) | Placeholder due to bug | Fix SSR URL & `/api/admin/course-assignments` path; separate LMS quizzes from school homework | Fix SSR fetch immediately (P0); add auto-graded quiz UX |
| **Certificates (LMS)** | `ONLINE_COURSES`, `TRAINING_INSTITUTE` | Learner / Admin | `app/api/lms/certificates/route.ts` | Live backend with server-side completion check & verification by `certificateNo` | **No UI** (sidebar links to K-12 `/grading-report-card`) | Learner certificate wallet, PDF download, public verification page, admin issuance/revocation UI | Build `/admin/[slug]/certificates` & PDF renderer integration |
| **School Teacher Dashboard** | `SCHOOL` | Teacher / Educator | `components/admin/TutorDashboard.tsx` | Live via `/api/admin/dashboard/educator/[slug]` + biometric clock-in | Functional but mixes shift clock-in with teaching; sidebar leaks `School Head` menu | Today's lesson-by-lesson timetable, marking backlog count, class attendance status, student support alerts | Fix `AdminLayout` menu bug (P0); add marking queue & lesson plan tasks |
| **Online Instructor Dashboard** | `ONLINE_COURSES` | Instructor / Tutor | **None** (routed to K-12 `TutorDashboard.tsx`) | None specific to LMS | Wrong vertical UX | Draft/published courses, learner completion & drop-off rates, pending assignment reviews, Q&A | Build dedicated `OnlineInstructorDashboard` |
| **Classroom Attendance** | `SCHOOL` | Teacher / Admin | `app/admin/[slug]/teacherattendance/TeachersAttendancePage.tsx`, `app/admin/[slug]/attendance/` | Live (`GET/POST /api/admin/attendance`), WhatsApp/SMS absence alerts, offline queue | Good UX with offline queue; **GET endpoint lacks auth** | Auth guard on `GET /api/admin/attendance` (P0); lock submitted attendance against unauthorized edits | Add auth/tenant check & submission lock/audit trail |
| **Timetable & Bell Schedule** | `SCHOOL` | Student / Teacher / Parent | `app/admin/[slug]/lessons/`, `components/school/TimetableScheduleView.tsx`, `GET /api/school/timetable` | Live `ClassSchedule` DB query + default CBC bell template fallback | Clean weekly grid | Auth check on `/api/school/timetable`; change notifications; exam timetable integration | Add auth guard & timetable change alerts |
| **CBC Curriculum & Report Cards** | `SCHOOL` | Principal / Teacher / Parent / Student | `lib/school/cbcEngine.ts`, `/api/admin/cbc/broadsheet`, `/admin/[slug]/report-card/[studentId]`, `/report-card/class/[className]` | Live & strong; `authorizeSchoolDocumentAccess` enforced on report card pages | High quality, print-ready | Competency rubric entry UI for teachers; parent/student view of competency trends over terms | Add teacher rubric entry & term-over-term competency chart |
| **Student ID Cards** | `SCHOOL` | Admin / Student | `app/admin/[slug]/student-id/[studentId]/page.tsx` | Live with QR code & `authorizeSchoolDocumentAccess` | Production-ready | Bulk class ID export | Optional batch export |
| **Parent Portal** | `SCHOOL` | Parent | `components/admin/ParentDashboard.tsx` + `components/school/ParentPortalClient.tsx` | Live (`/api/school/[slug]/parent-portal`, `/api/admin/dashboard/parent/[slug]`) | Rich multi-child switcher, M-Pesa STK push, fees, attendance, grades, AI advisor | Direct 2-way parent-teacher messaging thread; homework submission visibility | Add structured 2-way parent-teacher messaging |
| **School Fees & M-Pesa** | `SCHOOL` | Bursar / Principal / Parent | `fee`, `fee-invoices`, `fee-structure`, `student-fee-records`, `MpesaStkPushModal.tsx` | Live with PDF invoices/receipts & M-Pesa STK push | Comprehensive | Role scoping so teachers cannot access fee ledgers (blocked by `AdminLayout` menu fix) | Enforce `FINANCE`/`SCHOOL_ADMIN` guard on all fee APIs |
| **AI Assistants** | `SCHOOL` vs `ONLINE_COURSES` | All | `StudentLearningCompanionService`, `SchoolOperationsService`, `ParentAIAssistant`, `TeacherAIPanel`, `MascotCapabilityRegistry` | Live & well-scoped for `SCHOOL`; `ONLINE_COURSES` blocked from School AI with 0 LMS AI replacement | Good Socratic/safety guardrails for School | Page-aware context injection; Online Learner, Course Instructor, and Academy Admin AI assistants | Build `OnlineCoursesAIService` with course-material grounding |
| **Messaging & Notifications** | Both | All | `Notification`, `NotificationPreference`, `Announcement`, `whatsappSchoolService`, `schoolSmsService`, `studentmessages` | Notification models exist; WhatsApp/SMS live for School | `studentmessages` leaks all announcements regardless of `audience`; no 2-way Q&A or course discussions | Audience filtering on `studentmessages`, 2-way Q&A/discussions, LMS notifications (enrolment, feedback, certificate) | Fix `studentmessages` audience filter (P0); add Q&A & LMS triggers |

---

## 4. Security, Privacy & Tenant Isolation Findings

| Severity | Finding | File & Line | Impact |
|---|---|---|---|
| **P0 — Critical** | Unauthenticated & cross-tenant `GET /api/admin/students` and `POST /api/admin/students` | `app/api/admin/students/route.ts:L131-L165, L320-L321` | `withApiHandler(handleGET)` has no `requireAuth` or `requireTenant`. Calling `GET /api/admin/students` without `companyId` returns all students across all schools/tenants, including `loginCode`, `admissionNumber`, `email`, `phone`, and `nemisNumber`. |
| **P0 — Critical** | Unauthenticated `GET /api/admin/attendance` | `app/api/admin/attendance/route.ts:L8-L165` | Anyone with a `companyId` can fetch the student roster (including `loginCode` and `admissionNumber`) or staff attendance logs without session verification. |
| **P0 — Critical** | Unauthenticated `POST /api/school/assignments/submit` | `app/api/school/assignments/submit/route.ts:L4-L69` | Any caller supplying `studentId`, `assignmentId`, and `courseId` can create or overwrite homework submissions without authentication or tenant verification. |
| **P0 — Critical** | Teacher sidebar menu exposes Principal & Finance menus | `components/AdminLayout.tsx:L187-L200` | In `School Management` and `Hybrid Education` tenants, `TEACHER`/`EDUCATOR`/`LECTURER`/`TUTOR` match `isPrincipalCategory(categoryType)` and receive `allCategoryMenus["School Head"]` instead of `allCategoryMenus.Teacher`. |
| **P1 — High** | `studentmessages` leaks non-student announcements | `app/admin/[slug]/studentmessages/page.tsx:L30-L40` | Queries `prisma.announcement.findMany({ where: { companyId: company.id } })` without filtering by `audience` (`ALL`, `STUDENT`, `ACADEMIC_LEVEL`) or `status: "PUBLISHED"`. Staff-only or draft notices are visible to students. |
| **P1 — High** | `studentresources` leaks all school materials if student has 0 `CourseEnrollment` | `app/admin/[slug]/studentresources/page.tsx:L39-L43` | When `enrolledCourseIds.length === 0`, the `courseId` filter is omitted, returning every `CourseMaterial` in the tenant. |
| **P1 — High** | `GET /api/school/timetable` lacks session/tenant auth | `app/api/school/timetable/route.ts:L4-L16` | Accepts `companyId` query param without verifying session or tenant membership. |
| **P2 — Medium** | Student dashboard cache key uses `userId` without `companyId` | `app/api/admin/dashboard/student/[slug]/route.ts:L20` | `buildTenantCacheKey(userId, "student", {})` does not include `slug`/`companyId`, risking stale cross-tenant cache if a user belongs to multiple tenants. |

---

## 5. Verification Evidence Executed in This Audit

- **Executed:** `npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json tests/school-role-routing-reconciliation.test.ts`
- **Observed Result:** **11/11 checks passed** (Exit code 0). Verified `HEAD_TEACHER`, `PRINCIPAL`, `TEACHER`, `EDUCATOR`, `STUDENT`, `JUNIOR`, `SENIOR`, `PARENT` route to `/admin/educational-online-courses`, missing `companySlug` falls back safely to `/dashboards`, cross-tenant `preferredDestination` is blocked, and same-tenant student deep links are allowed.
- **Not Executed (by audit rule to avoid DB mutations):** `tests/education-separation-assurance.test.ts` (creates/updates/deletes DB records on `online-courses-academy`). Inspected via `read_file` instead.
