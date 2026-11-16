# School Management Experience Specification & Audit
**Education Model:** `SCHOOL` (and physical school module of `HYBRID`)  
**Scope:** Student (including Playgroup/Junior), Teacher, Principal, and Parent/Guardian

---

## 1. Core Product Identity

School Management is an **institutional K-12 / physical school environment** centered on the complete educational life of a learner within a school: admissions, classes & streams, academic years/terms, bell timetables, daily attendance, classroom teaching, homework, continuous assessment, CBC competency tracking, report cards, fees, parent engagement, and principal oversight.

**Canonical School Routes (Must Remain Compatible):**
- `/admin/[slug]` (role-resolved home: `PrincipalDashboard`, `TutorDashboard`, `StudentDashboard`, `PlaygroupDashboard`, `ParentDashboard`)
- `/admin/[slug]/student-portal`
- `/admin/[slug]/parent-portal`
- `/admin/[slug]/report-card/[studentId]`
- `/admin/[slug]/report-card/class/[className]`
- `/admin/[slug]/student-id/[studentId]`

---

## 2. School Student Experience

### 2.1 Current State vs Expected Experience
| Area | Current Implementation | Gap / Friction | Target Experience |
|---|---|---|---|
| **Home Dashboard** | `StudentDashboard.tsx` (`/admin/[slug]`) + `StudentPortalClient.tsx` (`/admin/[slug]/student-portal`). | Split across two UIs. `StudentDashboard` relies on `/api/admin/dashboard/student/[slug]`, which returns `404` if `StudentAcademicLevel` is missing and falls back to mock `'Mathematics I'` / `'Physics Basics'`. | Single cohesive school-day home: **Today's Bell Timetable**, **Due Homework**, **Unread Teacher/School Notices**, **Upcoming Exams**, **Academic & CBC Standing**, and **1-click Launch to Learning Companion**. |
| **Personal Timetable** | `TimetableScheduleView.tsx` + `/api/school/timetable` + `/admin/[slug]/studentschedule`. | Falls back to hardcoded mock teachers (`Mr. Otieno`, `Ms. Wanjiku`) when `ClassSchedule` is empty; no exam schedule overlay or timetable-change alerts. | Live `ClassSchedule` per classroom/stream with subject teacher names, room numbers, "Next Class" countdown, exam timetable tab, and change notifications. |
| **Learning & Classroom Interaction** | `StudentPortalClient.tsx` parses `lesson.content` JSON for study notes, CBC competencies, and key points; `studentresources` lists `CourseMaterial`. | `studentresources` leaks all school materials if `CourseEnrollment` is empty (common when students are only in `StudentAcademicLevel`). No student-to-teacher question thread per lesson. | Scope materials by student's classroom subjects (`CourseEducatorAssignment` + `CourseEnrollment`), show teacher-posted lesson notes, and add moderated "Ask Teacher" Q&A. |
| **Homework & Assignments** | `StudentAssignmentsPageClient.tsx` + `POST /api/school/assignments/submit` + `POST /api/student/submit-assignment`. | `/api/school/assignments/submit` has no auth check; no structured late-submission/resubmission policy enforcement; no file-upload preview or teacher rubric breakdown in student view. | End-to-end 10-step workflow: publish -> notify -> view instructions & attachments -> submit text/file/image -> timestamped status (`SUBMITTED`/`LATE`) -> teacher marks & feedback -> student reviews feedback & resubmits if allowed. |
| **Academic Progress & CBC** | `StudentPortalClient` displays numeric scores, letter grades, and CBC ratings (`EE`/`ME`/`AE`/`BE`); `cbcEngine.ts` computes KICD report cards. | `StudentDashboard` still labels the top card `"Current GPA"` (`3.5` fallback) — a tertiary/US metric rather than K-12 / CBC competency progression. | Display both **Subject Performance** and **CBC 4-Level Competency & Core Values Progression** (`EE`, `ME`, `AE`, `BE`) without collapsing outcomes into a single generic GPA. |
| **Communication & Safeguarding** | `studentmessages/page.tsx` shows announcements. | **Privacy bug:** queries all `Announcement` rows without `audience` or `status: "PUBLISHED"` filter. No 2-way moderated student-to-teacher questions. | Strictly filter notices to `ALL`, `STUDENT`, and student's `ACADEMIC_LEVEL`; provide moderated student-to-teacher Q&A; block access to staff discussions and peer records. |
| **Engagement & Early Learning** | `PlaygroupDashboard.tsx` + `/admin/[slug]/play/*` + `StickerAlbumModal` + `EarlyLearningPassportModal`. | Play Hub is well-built for `JUNIOR`, but older primary/secondary students lack reading challenges, revision streaks, and club/activity participation tracking. | Age-appropriate engagement: Play Hub for `JUNIOR`; personal revision streaks, reading challenges, and club participation badges for `STUDENT`/`SENIOR` (private/non-punitive, no public ranking). |
| **Student AI Assistant** | `StudentLearningCompanion.tsx` + `/api/school/[slug]/student-ai` (9 modes: `TEACH_ME`, `PRACTICE`, `QUIZ_ME`, `CHALLENGE_ME`, `REVISE_WITH_ME`, `TELL_ME_A_STORY`, `SHOW_ME`, `READ_WITH_ME`, `EXPLORE`). | Strong Socratic backend, but not contextually aware of the exact assignment/lesson the student currently has open unless passed manually. | Inject current subject, lesson, and assignment context into the companion; enforce Socratic hints (never auto-complete or auto-submit graded work). |

---

## 3. School Teacher Experience

### 3.1 Current State vs Expected Experience
| Area | Current Implementation | Gap / Friction | Target Experience |
|---|---|---|---|
| **Sidebar & Navigation** | `AdminLayout.tsx:L187-L200` | **Critical Bug:** `TEACHER`/`EDUCATOR` in `School Management` receives `allCategoryMenus["School Head"]` (including Fee Ledger, Student Invoices, Staff Members) instead of `allCategoryMenus.Teacher`. | Immediately route `TEACHER`/`EDUCATOR` to `allCategoryMenus.Teacher` (scoped to assigned classes, subjects, attendance, lesson prep, marking, and parent comms). |
| **Teacher Home Dashboard** | `TutorDashboard.tsx` + `/api/admin/dashboard/educator/[slug]`. | Prominent biometric/geofence Shift Clock-In widget dominates the header; lacks today's lesson-by-lesson schedule, unmarked attendance alerts, and pending marking queue count. | Center the dashboard on: **Today's Teaching Timetable**, **Attendance Not Yet Taken**, **Assignments Waiting for Marking**, **Assigned Classes & Subjects**, and **Student Support Alerts**. |
| **Classroom Attendance** | `TeachersAttendancePage.tsx` + `/api/admin/attendance` (with offline queue + WhatsApp/SMS absence alerts). | `GET /api/admin/attendance` lacks auth check; teachers can view all classes in the school instead of being scoped; no lock/approval workflow for correcting submitted registers. | Enforce auth + assigned-class scoping; lock submitted registers after cutoff and require Principal/Headteacher approval for post-submission edits (`AttendanceAuditLog`). |
| **Lesson Planning & Teaching** | `TeacherAIPanel.tsx` generates lesson plans, assignments, and assessments; `teachermaterials` & `teacherclasslist/[...]/upload-resources`. | AI-generated lesson plans are copy-paste text rather than saved to a persistent `LessonPlan` / syllabus coverage tracker linked to `ClassSchedule`. | Persist lesson plans per class/subject/week, track syllabus coverage, and attach materials directly to scheduled lessons. |
| **Assessment & Marking** | `teacherassignments`, `teachergrades`, `manage-course-assignments`, `manage-course-exams`, `GradingSidebar.tsx`. | Fragmented across `/teacherassignments`, `/teachergrades`, and `/teachersubjectlist/[courseId]/manage-course-*`. No unified "Marking Queue" or Draft vs Published grade state. | Unified **Marking Queue** showing ungraded submissions across assigned classes, rubric/CBC rating entry, Draft vs Published result states, and bulk feedback. |
| **Parent & Student Communication** | `send-message` under `teachersubjectlist/[courseId]/`, `whatsappSchoolService.ts`. | No unified teacher inbox for parent enquiries or student lesson questions. | Scoped class announcements, 1-to-1 parent academic/attendance updates, and moderated student Q&A inbox. |
| **Teacher AI Assistant** | `TeacherAIPanel.tsx` + `/api/admin/school-ai/*` + `SchoolOperationsService.getTeacherDailyBriefing`. | Standalone form panel; requires manual typing of subject/topic/submission text. | Context-aware copilot: pre-fill from open class/assignment, draft rubric feedback (always requiring explicit teacher approval before publishing), and flag at-risk learners. |

---

## 4. School Principal & Leadership Experience

### 4.1 Current State vs Expected Experience
| Area | Current Implementation | Gap / Friction | Target Experience |
|---|---|---|---|
| **Principal Command Center** | `PrincipalDashboard.tsx` + `getSchoolDashboardStats()`. | `trendData` (`[75, 80, 82, 85, 88, 90]`), `spotlight` (`Honor Roll Scholar`), and `impactReport` (`Core Curriculum`) are hardcoded/placeholder in `app/admin/[slug]/page.tsx:L710-L724`. Metrics lack drill-downs ("Attendance: 82%" doesn't show *which* class is dropping or *who* hasn't marked). | Actionable leadership console: **Class-level Attendance Anomalies**, **Academic Performance by Class & Subject**, **CBC Competency Distribution**, **Teacher Marking & Lesson Plan Compliance**, and **Pending Approvals**. |
| **Academic Quality Assurance** | `grading-report-card`, `cbc/broadsheet`, `school-reports`. | No automated tracking of curriculum coverage, lesson plan submission compliance, or marking backlog per teacher/department. | QA panel showing term assessment readiness, ungraded assessment backlogs, and report card approval sign-off before parent release. |
| **Student Welfare & Discipline** | `school-driver-incidents` exists for transport; no general school `DisciplineRecord` / `WelfareRecord` model. | No dedicated, role-restricted student discipline, counseling, or welfare case log for Principals/Guidance teachers. | Add `WelfareDisciplineRecord` with strict `PRINCIPAL`/`COUNSELOR` access controls and parent notification hooks. |
| **Financial & Fee Oversight** | `fee`, `fee-invoices`, `fee-structure`, `school-finance/summary`. | Good underlying finance tools, but Principal dashboard only links to them rather than surfacing collection % vs term target and class arrears alerts. | Role-gated Fee Collection & Arrears summary widget on `PrincipalDashboard` (hidden from unauthorized teaching staff). |

---

## 5. Parent & Guardian Experience

### 5.1 Current State vs Expected Experience
| Area | Current Implementation | Gap / Friction | Target Experience |
|---|---|---|---|
| **Family Dashboard & Portal** | `ParentDashboard.tsx` + `ParentPortalClient.tsx` (`/admin/[slug]/parent-portal`). | Strong multi-child switcher (`ChildSwitcher`), M-Pesa STK push (`MpesaStkPushModal`), fee summary, attendance rate, grades, CBC ratings, timetable, and `ParentAIAssistant`. | Unify `ParentDashboard` and `ParentPortalClient` data contracts so parents don't need to click through to `/parent-portal` for basic fee/attendance/homework visibility. |
| **Homework & Teacher Comms** | `parentchildren/[studentId]/assignments` + `/api/parent/contact-teacher`. | Parent dashboard shows only `totalPendingTasks` count ("See all N tasks") rather than actual assignment titles/due dates; no 2-way parent-teacher message thread view. | Display upcoming homework list with submission status (`Submitted` / `Missing` / `Graded`) and a 2-way Parent-Teacher message thread. |
| **Isolation from Online Courses** | `resolveSchoolActorContext` blocks `ONLINE_COURSES`. | `AdminLayout.tsx` still allows `PARENT` role in any tenant if assigned. | Ensure `Parent` portal/menu is active only in `SCHOOL` (and `HYBRID` school module), never copied into `ONLINE_COURSES`. |
