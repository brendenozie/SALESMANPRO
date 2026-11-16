# Education Interaction & Architecture Comparison
**Models Covered:** `SCHOOL` vs `ONLINE_COURSES` vs `TRAINING_INSTITUTE` vs `HYBRID`

---

## 1. Side-by-Side Environment Comparison

| Dimension | School Management (`SCHOOL`) | Online Courses (`ONLINE_COURSES`) | Training Institute (`TRAINING_INSTITUTE`) | Hybrid Education (`HYBRID`) |
|---|---|---|---|---|
| **Primary Metaphor** | Institutional School Day & Academic Term | Self-Paced / Cohort Digital Academy | Vocational / Professional Cohort & Practicals | Dual Physical + Digital Institution |
| **Student / Learner Home** | Today's bell timetable, due homework, subject teachers, school notices, CBC & exam progress | Resume last lesson, enrolled courses (% progress), due quizzes/projects, live sessions, earned certificates | Active training programme, cohort schedule, workshop check-in, practical assessments, accreditation status | Tabbed/unified daily view: Today's Classes + Active Online Modules (distinct progress) |
| **Educator / Instructor Home** | Assigned classes/streams, roll-call attendance, lesson plans, homework/exam marking, parent comms | Published/draft courses, course builder, learner completion funnel, assignment reviews, Q&A | Cohort roster, workshop attendance, practical skill sign-off, training materials | Classroom teaching schedule + linked online course modules |
| **Leadership / Admin Home** | `PrincipalDashboard`: school-wide attendance anomalies, class/subject performance, teacher compliance, fees, welfare | `AcademyAdminDashboard`: course catalogue quality, publication approvals, enrolments, completion rates, certificates, revenue | `InstituteAdminDashboard`: intakes/cohorts, trainer allocations, practical compliance, employer billing, accreditations | `HybridEducationDashboardClient`: SMS Principal Console + LMS Academy Console with explicit sync rules |
| **Core Academic Unit** | `AcademicYear` -> `Term` -> `AcademicLevel` -> `Classroom` -> `Course` (Subject) | `Course` -> `Module` -> `Lesson` | `Programme` (`Course`) -> `Cohort/Intake` -> `Module` -> `Session/Practical` | Both `Classroom` (physical) and `Course -> Module -> Lesson` (digital) |
| **Enrolment Mechanism** | Admissions (`Student` + `StudentAcademicLevel` + `Classroom`) | Self-service / Paid / Admin Enrolment (`CourseEnrollment` via `userId`/`consumerId`/`studentId`) | Cohort intake registration (`CourseEnrollment` + `Cohort` / `Employer`) | Physical admission + optional/assigned `CourseEnrollment` |
| **Attendance vs Progress** | Daily/Lesson `AttendanceRecord` (`PRESENT`, `ABSENT`, `TARDY`, `EXCUSED`) | `UserProgress` (`progressPercentage`, `lastAccessed`) + `CourseEnrollment.progress` | Workshop/Practical `AttendanceRecord` + `UserProgress` | Physical attendance ≠ online lesson completion (never auto-merged) |
| **Assessment & Credentials** | Homework, CATs, Exams, CBC 4-Level (`EE`/`ME`/`AE`/`BE`), Term Report Cards, Student IDs | Auto-graded Quizzes, Instructor-marked Projects, `CourseCertificate` (`CERT-...`) | Practical Competency Sign-off (Competent / NYC), Accredited Certificates | School grades & online quiz scores kept separate unless explicitly mapped |
| **Parent / Guardian Role** | **Core:** Multi-child switcher, attendance alerts, fee ledger & M-Pesa, report cards, teacher comms | **Excluded** by default (learners manage own account/billing; sponsor view only if explicitly enabled) | **Employer/Sponsor** view (optional) for sponsored trainees | Parent portal applies **only** to physical school records |
| **AI Assistants** | `StudentLearningCompanionService` (Socratic), `TeacherAIPanel`, `SchoolOperationsService` (Principal), `ParentAIAssistant` | `OnlineLearnerAI`, `InstructorCourseAI`, `AcademyAdminAI` *(currently missing)* | `TraineeAI`, `TrainerAI`, `InstituteAdminAI` *(currently missing)* | Context-switched AI respecting active module & safety profile |

---

## 2. Shared Infrastructure vs Separate User Experiences

### 2.1 Shared Underlying Services (Do Not Duplicate)
- **Authentication & Session:** NextAuth (`lib/auth.ts`), `verifyAuth()`, `destinationResolver.ts`
- **Tenant Management & Guards:** `Company`, `findCompanyCached()`, `resolveVerticalTaxonomy()`, `assertEducationModel()`
- **Notification Engine:** `Notification`, `NotificationRecipient`, `NotificationDevice`, `NotificationPreference`, `whatsappSchoolService.ts` / `schoolSmsService.ts` (generalized to tenant notification dispatcher)
- **File Storage & Media:** Cloud asset engine (`lib/media/cloudAssetReferenceEngine.ts`)
- **Payments & Billing:** M-Pesa STK Push, payment links, `Payment` ledger
- **PDF & Document Engine:** `lib/documents/engine.ts` (`schoolAcademicRenderers`, `studentReportRenderers`, `certificateRenderers`)
- **AI Core & Credit Accounting:** `lib/ai/` provider, credit tracking, and `MascotCapabilityRegistry`
- **Audit Logging:** `AIAgentTask`, `AIAgentApproval`, `StaffAttendanceAuditLog`

### 2.2 Strictly Separated Boundaries (Never Merge UIs or Domain Semantics)
1. **School Attendance ≠ Online Lesson Completion:** Marking a student present in Grade 7 East does not mark an online lesson complete, and watching a video does not mark physical school attendance.
2. **School Class ≠ Online Course:** A `Classroom` has a bell schedule, form teacher, and physical roster; an online `Course` has self-paced `Module` -> `Lesson` progression and `CourseEnrollment`.
3. **School Teacher ≠ Online Instructor:** Teachers manage daily roll call, CBC rubrics, and parents; Instructors manage course authoring, drop-off analytics, Q&A, and course reviews.
4. **Report Card ≠ Course Certificate:** KICD CBC Term Report Cards (`/report-card/[studentId]`) are institutional term records; `CourseCertificate` (`CERT-...`) is a course-completion credential.
5. **Principal Dashboard ≠ Academy Admin Dashboard:** Principals oversee student welfare, class attendance anomalies, teacher compliance, and term fees; Academy Admins oversee course approvals, catalogue quality, instructor activity, and learner completion.
