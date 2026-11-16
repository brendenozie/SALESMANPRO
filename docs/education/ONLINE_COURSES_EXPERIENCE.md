# Online Courses (LMS) Experience Specification & Audit
**Education Models:** `ONLINE_COURSES` (Primary), `TRAINING_INSTITUTE`, and the LMS module of `HYBRID`  
**Scope:** Online Learner, Course Instructor, Academy Administrator, Training Institute Administrator, and Hybrid Administrator

---

## 1. Core Product Identity

Online Courses is a **digital learning-delivery and mastery environment**. Its central concern is enabling learners to discover, enrol in, consume, complete, and demonstrate mastery of structured courses—while enabling instructors to author, deliver, assess, and continuously improve courses, and academy administrators to govern catalogue quality, enrolments, certificates, and platform performance.

**Non-Negotiable Rule:** Online Courses must **not** reuse K-12 school dashboards (`StudentDashboard`, `TutorDashboard`, `PrincipalDashboard`), K-12 CBC portals (`student-portal`), or K-12 classroom/term report cards (`grading-report-card`).

---

## 2. Online Course Learner Experience

### 2.1 Current State vs Expected Experience
| Area | Current Implementation | Gap / Friction | Target Experience |
|---|---|---|---|
| **Learner Home Dashboard** | **Missing.** `app/admin/[slug]/page.tsx:L526-L563` routes `STUDENT`/`SENIOR` to K-12 `StudentDashboard.tsx`, which fails (`404` due to missing `StudentAcademicLevel`) and renders mock `'Mathematics I'`. | Online learners see K-12 GPA, classroom timetable, and CBC portal links instead of their courses. | Dedicated `OnlineLearnerDashboard`: **Continue Learning (Resume Last Lesson)**, **Enrolled Courses with % Progress**, **Due Quizzes & Assignments**, **Upcoming Live Sessions**, **Earned Certificates**, and **Recommended Courses**. |
| **Course Discovery & Enrolment** | `app/site/[slug]/courses/products/[id]/page.tsx` renders e-commerce `ProductDetail` (`MarketListing`); unused `CourseDetailView.tsx` has mock curriculum & dead buttons. | Cannot discover real `Course` records, filter by category/level, inspect real modules/lessons, or enrol directly into `CourseEnrollment`. | Public & in-app **Course Catalogue** backed by `Course` (`status: PUBLISHED`), search/category/price filters, prerequisites, real module/lesson preview (`isFreePreview`), instructor profile, and 1-click free or paid enrolment (`CourseEnrollment`). |
| **Course Player** | **Missing** for `ONLINE_COURSES` (only fitness `MemberDashboardClient.tsx` calls `/api/member/my-courses`). `POST /api/lms/progress` exists but has **0 UI callers**. | Learners have no UI to watch course videos, read lesson text, download materials, mark lessons complete, or resume where they left off. | Dedicated **Course Player** (`/admin/[slug]/learn/[courseId]` & public learner route): collapsible module/lesson sidebar, video/audio/markdown/download viewer, embedded lesson quiz, `UserProgress` persistence (`lastAccessed`, `progressPercentage`), bookmarks/notes, and Previous/Next lesson navigation. |
| **Progress & Completion** | `POST /api/lms/progress` updates `UserProgress` and recalculates `CourseEnrollment.progress` & `status: COMPLETED`. | Progress is never triggered from UI; completion rules don't yet gate on required quizzes/assignments. | Compute completion from **lesson completion + required quiz/assignment pass criteria**; prevent marking a course complete merely by opening the first lesson. |
| **Assessments & Assignments** | `app/admin/[slug]/course-assignments/page.tsx` is broken (SSR fetch fails, falls back to mock `Algebra I`/`Hamlet`). | Learners cannot take auto-graded course quizzes or submit LMS project assignments with retake/time-limit rules. | Auto-graded interactive **Quizzes** (MCQ, multi-select, true/false, short answer) with retake policies & timers, plus instructor-marked **Assignments/Projects** with submission history and feedback. |
| **Learner Engagement** | **Missing.** No `CourseDiscussion`, `QAThread`, `CourseReview`, or `LiveSession` models/UIs exist. | Courses feel like static lists without community or instructor interaction. | Per-lesson **Q&A / Discussions**, **Instructor Announcements**, **Live Session** schedule/join links, **Course Reviews & Ratings**, and **Achievement Milestones**. |
| **Certificates** | `app/api/lms/certificates/route.ts` verifies completion server-side and generates `CERT-...` records; **0 UI callers**. | Sidebar links `"Certificates & Grades"` to K-12 `/grading-report-card`. Learners cannot view or download earned certificates. | **My Certificates** wallet with downloadable PDF (`certificateRenderers.ts`), LinkedIn/shareable link, and public verification via `?certificateNo=`. |
| **Learner AI Assistant** | **Missing.** `resolveSchoolActorContext` blocks `ONLINE_COURSES` (`403`) with no replacement. | No AI companion for online learners. | **Online Learner AI Companion**: grounded strictly in the current course's approved lessons/materials, capable of explaining concepts, summarizing completed lessons, generating practice questions, and recommending the next lesson. |

---

## 3. Course Instructor Experience

### 3.1 Current State vs Expected Experience
| Area | Current Implementation | Gap / Friction | Target Experience |
|---|---|---|---|
| **Instructor Dashboard** | **Missing.** `app/admin/[slug]/page.tsx` routes `EDUCATOR`/`TUTOR`/`LECTURER` to K-12 `TutorDashboard.tsx` (with biometric shift clock-in). | Instructors see physical classroom attendance and K-12 shift clock-in instead of course publishing and learner analytics. | Dedicated `OnlineInstructorDashboard`: **Published & Draft Courses**, **Total Enrolments**, **Average Completion Rate**, **Pending Assignment Reviews**, **Unanswered Learner Questions**, and **Recent Course Reviews**. |
| **Course Creation & Management** | `CourseBuilderClient.tsx` (`/admin/[slug]/course-builder`) supports creating courses, modules, and lessons (`Video`/`Text`/`Quiz`/`Download` icons, `isFreePreview`, `isPublished`). | Missing learning objectives, prerequisites, completion criteria, embedded quiz builder, learner preview mode, and submit-for-approval workflow. | Full 15-step workflow: metadata & objectives -> prerequisites -> modules & ordered lessons -> video/resource uploads -> quiz/assignment attachment -> completion rules -> **Preview as Learner** -> Submit for Review / Publish. |
| **Learner & Submission Management** | Fragmented across `/admin/[slug]/students` (K-12 Student table) and broken `/course-assignments`. | Instructors cannot easily see inactive learners, filter enrolled learners by course, or grade LMS project submissions in one workspace. | **Course Roster & Grading Desk**: enrolled learners per course, progress %, last active date (inactive learner alerts), pending submissions queue, rubric feedback, and course announcements. |
| **Course Analytics & Improvement** | **Missing.** No lesson drop-off, quiz pass rate, or FAQ analytics exist. | Instructors have no data on *where* learners abandon a course or *which* quiz questions fail most. | **Course Insights**: lesson-by-lesson completion funnel, abandonment points, quiz score distribution, learner feedback themes, and completion rate trends. |
| **Instructor AI Assistant** | **Missing.** (`TeacherAIPanel.tsx` calls K-12 `/api/admin/school-ai/*` which is blocked for `ONLINE_COURSES`). | No AI course-authoring or analytics assistant for instructors. | **Instructor AI Copilot**: generate course outlines, lesson drafts, learning objectives, quiz banks, FAQ summaries, and course improvement suggestions—all editable and requiring explicit instructor approval before publishing. |

---

## 4. Online Academy Administrator Experience

### 4.1 Current State vs Expected Experience
| Area | Current Implementation | Gap / Friction | Target Experience |
|---|---|---|---|
| **Academy Command Center** | `EducationDashboardClient.tsx` + `getOnlineCoursesDashboardData()`. | Quick actions link to K-12 `/grading-report-card`, `/teachers`, `/calendar`; `tasks` falls back to hardcoded mock tasks; lacks course quality & approval metrics. | **Academy Admin Console**: Catalogue health, Pending Course Approvals, Active Instructors, Enrolment & Completion trends, Certificate Issuance log, Learner Support tickets, and Revenue/Subscriptions. |
| **Course Quality & Approvals** | Courses toggle `DRAFT`/`PUBLISHED` directly without an approval gate. | Academy admins cannot review, request changes on, or approve/reject instructor-submitted courses. | `PENDING_REVIEW` course status, quality checklist (modules, lessons, objectives, assessment), approve/reject with reviewer notes. |
| **Certificates & Compliance** | `GET/POST /api/lms/certificates` exists; no admin UI. | Cannot inspect, issue, or revoke certificates from the admin dashboard. | **Certificate Registry** (`/admin/[slug]/certificates`): view all issued certificates, revoke with reason, verify authenticity, and customize certificate templates. |

---

## 5. Training Institute & Hybrid Extensions

### 5.1 Training Institute (`TRAINING_INSTITUTE`)
Currently shares `EducationDashboardClient` and `"Training Institute"` menu (`CATEGORY_MENUS.ts:L3935`), which maps to `/courses`, `/course-builder`, `/calendar`, `/grading-report-card`.
- **Missing Capabilities:** Cohort/Intake management (`startDate`, `endDate`, `capacity`), Workshop/Practical session attendance, Practical competency evaluations (Pass/Not Yet Competent), Industry/Employer sponsorship & billing, and Accredited certification records.

### 5.2 Hybrid Education (`HYBRID`)
Currently uses `HybridEducationDashboardClient.tsx` (a toggle between `PrincipalDashboard` and `EducationDashboardClient`) for admins, while `STUDENT` and `TEACHER` roles see only K-12 views.
- **Missing Capabilities:**
  - Hybrid Student view showing both **Physical Class Timetable** and **Online Self-Paced Modules** cleanly separated.
  - Hybrid Teacher view allowing classroom teachers to assign supplementary online modules without mixing school attendance with online lesson completion.
  - Explicit institutional sync rules (e.g., an online assessment only counts toward a school term grade when explicitly mapped and approved).
