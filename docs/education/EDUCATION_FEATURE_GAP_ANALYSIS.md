# Education Feature Gap Analysis
**Audit Scope:** Verified codebase inspection across `app/`, `components/`, `lib/`, and `prisma/schema.prisma`.

---

## 1. Broken Workflows & Critical Bugs (Immediate Remediation Required)

| ID | Issue | Model / Role | Exact Location | Evidence & Impact | Priority |
|---|---|---|---|---|---|
| **GAP-01** | **Unauthenticated Student Roster API** | `SCHOOL` / All | `app/api/admin/students/route.ts:L131-L165, L320-L321` | `withApiHandler(handleGET)` & `handlePOST` omit `requireAuth` and `requireTenant`. Calling `GET /api/admin/students` without `companyId` returns all students across all tenants including `loginCode`, `admissionNumber`, `email`, and `phone`. | **P0** |
| **GAP-02** | **Unauthenticated Attendance GET API** | `SCHOOL` / Staff | `app/api/admin/attendance/route.ts:L8-L165` | `GET` has no session or tenant check; exposes student roster (`admissionNumber`, `loginCode`) and staff attendance logs for any `companyId`. | **P0** |
| **GAP-03** | **Unauthenticated Assignment Submission API** | `SCHOOL` / Student | `app/api/school/assignments/submit/route.ts:L4-L69` | `POST` accepts `{ studentId, assignmentId, courseId }` without `verifyAuth()` or `resolveSchoolActorContext()`, allowing unauthenticated overwrites. | **P0** |
| **GAP-04** | **Teacher Sidebar Menu Leaks Principal & Finance Menus** | `SCHOOL`, `HYBRID` / Teacher | `components/AdminLayout.tsx:L187-L200` | `TEACHER`/`EDUCATOR`/`LECTURER`/`TUTOR` in `School Management` or `Hybrid Education` match `isPrincipalCategory(categoryType)` and receive `allCategoryMenus["School Head"]` instead of `allCategoryMenus.Teacher`. | **P0** |
| **GAP-05** | **Broken Course Assignments SSR Page** | `ONLINE_COURSES`, `SCHOOL` / Instructor, Admin | `app/admin/[slug]/course-assignments/page.tsx:L130-L199` | Calls `fetch("/api/course-assignments")` (relative URL without host & missing `/admin/`) in a Server Component. Always throws, sets `fetchError = true`, and renders hardcoded mock data (`Algebra I`, `Hamlet`). | **P0** |
| **GAP-06** | **Online Learners Routed to K-12 Student Dashboard (404 -> Mock Data)** | `ONLINE_COURSES`, `TRAINING_INSTITUTE` / Learner | `app/admin/[slug]/page.tsx:L526-L563`, `app/api/admin/dashboard/student/[slug]/route.ts:L47-L48` | `STUDENT`/`SENIOR` ignores `taxonomy.educationModel`. `/api/admin/dashboard/student/[slug]` requires `StudentAcademicLevel`, returns `404` for online learners, and triggers hardcoded mock `'Mathematics I'` / `'Physics Basics'`. | **P0** |
| **GAP-07** | **Online Instructors Routed to K-12 Teacher Dashboard** | `ONLINE_COURSES`, `TRAINING_INSTITUTE` / Instructor | `app/admin/[slug]/page.tsx:L663-L802`, `components/admin/TutorDashboard.tsx` | `EDUCATOR`/`TUTOR`/`LECTURER` ignores `taxonomy.educationModel`, rendering K-12 `TutorDashboard` (with biometric shift clock-in & `/teacherattendance`). | **P0** |
| **GAP-08** | **Student Messages Leaks Non-Student Announcements** | `SCHOOL` / Student | `app/admin/[slug]/studentmessages/page.tsx:L30-L40` | Queries `prisma.announcement` for `companyId` without `audience` (`ALL`, `STUDENT`, `ACADEMIC_LEVEL`) or `status: "PUBLISHED"` filter. | **P1** |
| **GAP-09** | **Student Resources Leaks All Materials When 0 Enrollments** | `SCHOOL` / Student | `app/admin/[slug]/studentresources/page.tsx:L39-L43` | When `enrolledCourseIds.length === 0`, omits `courseId` filter and returns every `CourseMaterial` in the school. | **P1** |
| **GAP-10** | **Unauthenticated Timetable API** | `SCHOOL` / All | `app/api/school/timetable/route.ts:L4-L16` | Accepts `companyId` without session or tenant verification; returns hardcoded mock teachers when `ClassSchedule` is empty. | **P1** |

---

## 2. Missing & Incomplete Features — Online Courses (`ONLINE_COURSES`)

| ID | Missing / Incomplete Capability | Current State | Impact | Priority |
|---|---|---|---|---|
| **LMS-01** | **Dedicated Course Player UI** | `POST /api/lms/progress` exists with **0 UI callers**. Only fitness `MemberDashboardClient` has a basic course list. | Learners cannot consume courses, track lesson completion, or resume learning. | **P0** |
| **LMS-02** | **Course Discovery & Real Enrolment Flow** | `app/site/[slug]/courses/products/[id]/page.tsx` renders e-commerce `ProductDetail`; `CourseDetailView.tsx` has mock curriculum & dead `Enroll in Program` button. | Public visitors/learners cannot browse real courses or enrol into `CourseEnrollment`. | **P1** |
| **LMS-03** | **Online Learner Sidebar Menu** | `AdminLayout.tsx:L155-L158` gives all `STUDENT` users `allCategoryMenus.Student` (`CBC & AI Learning Portal`, `My Classes`). | Online learners see K-12 CBC links instead of My Courses, Catalogue, and Certificates. | **P1** |
| **LMS-04** | **Certificates UI & PDF Download** | `GET/POST /api/lms/certificates` exists with **0 UI callers**; sidebar & `EducationDashboardClient` link to K-12 `/grading-report-card`. | Learners cannot view/download certificates; admins cannot issue/revoke them. | **P1** |
| **LMS-05** | **Auto-Graded Course Quizzes & Completion Gating** | `Lesson` has no interactive quiz runner; `POST /api/lms/progress` only counts lesson percentage. | Progress is not gated by quiz/assignment mastery. | **P1** |
| **LMS-06** | **Online Course Instructor Dashboard & Analytics** | No lesson drop-off, quiz pass rate, inactive learner alerts, or instructor Q&A workspace. | Instructors cannot monitor learner drop-off or improve course quality. | **P1** |
| **LMS-07** | **Course Discussions, Q&A & Reviews** | No `CourseDiscussion`, `QAThread`, or `CourseReview` models or UIs. | Static content experience with no peer/instructor interaction or social proof. | **P2** |
| **LMS-08** | **Online Courses AI Assistants** | `resolveSchoolActorContext` blocks `ONLINE_COURSES` (`403`); `ai-studio` sets `isEducational = false`; no LMS AI service exists. | Learners, instructors, and academy admins lack contextual AI support. | **P2** |
| **LMS-09** | **Course Publication Approval Workflow** | Courses toggle `DRAFT`/`PUBLISHED` directly; no `PENDING_REVIEW` queue for Academy Admins. | Academy admins cannot enforce quality gates before courses go live. | **P2** |
| **LMS-10** | **Live / Scheduled Sessions & Learning Paths** | No `LiveSession` or `LearningPath` / prerequisite enforcement models. | Cannot schedule live webinars or structured multi-course tracks. | **P3** |

---

## 3. Missing & Incomplete Features — School Management (`SCHOOL`)

| ID | Missing / Incomplete Capability | Current State | Impact | Priority |
|---|---|---|---|---|
| **SMS-01** | **Actionable Principal Drill-Downs & Live Trends** | `PrincipalDashboard.tsx` + `app/admin/[slug]/page.tsx:L710-L724` use hardcoded `trendData`, `spotlight`, and `impactReport`. | Principal sees static charts rather than class attendance anomalies, marking backlogs, or live academic trends. | **P1** |
| **SMS-02** | **Unified School Student Daily Home** | Split between `StudentDashboard.tsx` (with mock fallback & `"Current GPA"`) and `StudentPortalClient.tsx`. | Students must click into `/student-portal` to see real timetable, CBC ratings, and AI companion. | **P1** |
| **SMS-03** | **Attendance Submission Lock & Audit Trail** | `TeachersAttendancePage.tsx` saves attendance, but no lock prevents post-cutoff edits without Principal approval. | Attendance integrity risk. | **P1** |
| **SMS-04** | **Unified Teacher Marking Queue & Draft/Published Grades** | Split across `/teacherassignments`, `/teachergrades`, and `/teachersubjectlist/[courseId]/manage-course-*`. | Teachers lack a single queue of ungraded work and Draft vs Published result controls. | **P1** |
| **SMS-05** | **Structured Lesson Plan Persistence & Syllabus Coverage** | `TeacherAIPanel` generates lesson plans as ephemeral text; not saved to a `LessonPlan` model or linked to `ClassSchedule`. | Principals cannot monitor lesson plan submission compliance. | **P2** |
| **SMS-06** | **Discipline & Student Welfare Records** | Only transport incidents (`school-driver-incidents`) exist; no school-wide `WelfareDisciplineRecord` with restricted access. | Welfare/discipline tracking relies on external spreadsheets. | **P2** |
| **SMS-07** | **2-Way Parent-Teacher Messaging & Homework Detail** | `ParentDashboard.tsx` shows only `totalPendingTasks` count; `studentmessages` is 1-way announcements. | Parents and teachers lack structured 2-way communication threads. | **P2** |
| **SMS-08** | **Context-Aware School AI Injection** | `StudentLearningCompanion` and `TeacherAIPanel` require manual topic/submission selection. | AI does not automatically read the currently open lesson, class, or assignment. | **P2** |

---

## 4. Missing Features — Training Institute & Hybrid

| ID | Missing / Incomplete Capability | Model | Impact | Priority |
|---|---|---|---|---|
| **TRN-01** | **Cohorts, Intakes, Workshop Attendance & Practical Evaluations** | `TRAINING_INSTITUTE` | Currently indistinguishable from `ONLINE_COURSES` admin shell; cannot run vocational cohorts or practical sign-offs. | **P2** |
| **HYB-01** | **Hybrid Student & Teacher Role Views + Explicit Sync Rules** | `HYBRID` | Only Admin has `HybridEducationDashboardClient`; students and teachers see only K-12 views. | **P2** |
