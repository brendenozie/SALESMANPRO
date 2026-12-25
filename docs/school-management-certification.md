# School Management: audit and certification

Date: 2026-12-25. Scope: companies with the education model SCHOOL. Online Courses, Training Institute and Hybrid keep their own rules and pages.

Evidence is one of: **test** (`npm run test:school`, real API routes and a real database), **app** (seen working in the running app with a demo school), or **read** (code read only).

## 1. Result

A family can apply on the website, the office enrols the child from that application, the teacher takes the register, sets and marks work, the office publishes the term, and the parent and pupil see it. Before this work that chain broke in several places: the website form asked nothing about a child, publishing a term always failed, parent messages were not saved, and the teacher's mark book crashed as soon as it listed a pupil.

| Area | Score | Why not higher |
| --- | --- | --- |
| Admin dashboard | 92 | Figures come from the database. The desktop app's copy was not opened |
| Staff and teacher | 90 | Every route read; 12 opened in the app. The side menu still offers some business tools a teacher is refused |
| Parent portal | 93 | Real M-Pesa payment not tried |
| Student portal | 91 | Study coach answers need an AI key and were not tried |
| Public website | 90 | Website builder editing was not tried in the builder |
| Frontend and backend integration | 91 | Library, hostel and transport pages were checked for theme only |
| Communication | 90 | Notices scheduled for later appear on time but send no alert |
| Data accuracy | 94 | |
| Security and permissions | 94 | |
| Theme consistency | 90 | 95 screens restyled by script, 12 looked at in light or dark |
| Responsiveness and performance | 84 | Two screens checked at phone width. No production build or load test |
| **Overall** | **91** | Mean of the eleven |

## 2. Workflows

| Workflow | Result | Evidence |
| --- | --- | --- |
| Admissions: website form, office, enrolment, parent account linked | Works | test A1, A2, app |
| Attendance: class register, office correction, parent told of an absence | Works | test B1, B2, app |
| Assessment: exam and homework set, handed in, marked, reaches the mark book | Works | test C1 to C5, app |
| Report cards: term published, snapshot saved, family told, later changes logged | Works | test C1 |
| Fees: invoice, part payment, balance and receipt for the parent | Works | test D1, D2, app |
| Announcements: each audience and nobody else | Works | test E1, app |
| Parent enquiries: parent, the child's teacher, one conversation per child | Works | test E2 |

## 3. What was wrong and is fixed

### Records and rights

- Student, parent and teacher routes decide from the signed-in person and the database (`lib/school/portalAccess.ts`). They used to rely on the ids they were sent.
- Teachers reach their own classes and subjects. A teacher with no assignment reaches no pupils.
- Marks stay with staff until published. Exams reach the browser without answers, and the server marks them.
- School finance needs a finance permission.
- Report card files and PDFs check who is asking.
- Adding a pupil or parent never changes an account that belongs to someone else.
- A paybill payment whose admission number exists in two schools is left for the office instead of credited to one of them.
- The website sends visitors only announcements published for everyone.
- Refusals in the school service return 403 with a reason instead of a server error.

### Numbers

- Missing marks were shown as 70 on competency report cards, attendance as 92% or 100%, and the reports page drew an invented attendance curve. All are now real or empty.
- Averages mixed marks out of 20, 50 and 100. They now use percentages. The broadsheet ranked pupils by name; it now ranks by mean, for the chosen term.
- Office registers lacked the school's id, and a day could hold two entries for one pupil. There is one entry per pupil and day.

### Screens that did not work

- Teacher: mark book, assignments, materials, student roster, subject reports, exam and homework questions, class events and send message used sample data, addresses that do not exist, or crashed.
- Parent: academics, schedule, assignments, attendance, grades, messages and resources showed samples or failed on the shape of the data.
- Student: grades were always empty, resources never loaded, and the result of a finished quiz could not be drawn.
- Office: finance summary, exam publishing, principal's insights and the class broadsheet failed on every request or gave wrong results.
- Duplicate teacher screens now lead to the one that works. Their old components are still in the repository, unused.

### Website

- Portal and sign-in buttons led to a page that does not exist. Section links work from every page.
- `/courses/contact?apply=1` takes applications for a place. `/contact`, `/about`, `/apply` and `/admissions` lead to real pages.
- Notices show the school's published announcements. Section titles can be edited in the website builder, as it already promised.
- The shop bar with Cart and Account no longer appears on phones.

### Theme

24 school screens had their own light and dark switch, and some reset the whole app to light on each visit. They now follow the app's setting. 95 screens gained the missing light or dark styling. Report cards, certificates and ID cards keep their paper look.

## 4. Kept apart from Online Courses

`isSchoolBusiness` and `isCourseBusiness` use the education model, never the address alone: test H1 covers four models at three addresses, including `educational-online-courses`, the address of Mount Moriah International School. Its own records were not opened or changed. The online course tests were run again (section 6). Shared code touched, with its effect on other businesses:

| File | Effect elsewhere |
| --- | --- |
| `handlePrismaError` | Refusals from AI services now return their own status and reason |
| `company-fetcher` | Websites receive only published announcements for everyone |
| `properties-inquiries` | The details window is no longer hidden behind the side menu |
| Conversation details API | Loads for every business. It asked for a field that does not exist |
| `InquiriesClientPage`, `TenantContactForm` | School options are off unless the company is a school |
| `mpesaCallbackHandler` | School fee branch only |

## 5. Not done

1. **Desktop app**: 25 or so teacher and parent screens there still open the older components. Its route generator is out of date for several business types, and rerunning it would change them too.
2. **Scheduled announcements** send no alert when their time comes.
3. **Paybill**: record each school's paybill number, so payments with the same admission number can be told apart.
4. **Old teacher components** (18 files) can be deleted once you agree.
5. **Teacher menu**: Website Builder, Direct Pay Links and similar tools are shown to teachers, who are refused.
6. Pupils have no active or left status, so leavers count as enrolled.

## 6. Tests

| Check | Result |
| --- | --- |
| School workflows, access and isolation (`test:school`) | 21 of 21 |
| Online courses (`test:online-courses`) | 32 of 32 |
| Staff access to school admin routes (`test:staff-api`, 52 routes, 441 calls) | 0 failed |
| Staff permissions, open routes, route access, admin pages | All passed |
| Older school tests: documents, competency curriculum, portals, admin dashboard, role routing, education separation in code, payment extensions | 7 of 7 scripts |
| `check:admin-pages`, `arch:check` | Clean |
| Type check of the changed files | No missing name or field in a screen or route that is in use. Older typing warnings remain |
| Running app, demo school, four roles | About 35 pages opened; the 3 a role may not open refused it |

The competency curriculum test was changed: a late pupil now counts as having attended, as everywhere else.

Not run: a production build, a load test, real M-Pesa and card payments, and two older scripts (`education-separation-assurance`, `student-flow-and-ai-companion-e2e`) that write to the development database's own school records.

## 7. Routes

Admin pages are under `/admin/[slug]/`.

### Teacher pages

`teacherassignments`, `teacherattendance`, `teacherclasslist/[academicLevelId]/[classId]/class-announcements`, `teacherclasslist/[academicLevelId]/[classId]/class-attendance`, `teacherclasslist/[academicLevelId]/[classId]/class-event/[eventId]/registrations`, `teacherclasslist/[academicLevelId]/[classId]/class-event`, `teacherclasslist/[academicLevelId]/[classId]/class-reports`, `teacherclasslist/[academicLevelId]/[classId]/class-schedule`, `teacherclasslist/[academicLevelId]/[classId]/consolidated-grades`, `teacherclasslist/[academicLevelId]/[classId]/generate-reports`, `teacherclasslist/[academicLevelId]/[classId]/manage-assignments`, `teacherclasslist/[academicLevelId]/[classId]/manage-students`, `teacherclasslist/[academicLevelId]/[classId]/upload-resources`, `teacherclasslist`, `teachergrades`, `teachermaterials`, `teacherschedule`, `teacherstudents`, `teachersubjectlist/[courseId]/attendance-report`, `teachersubjectlist/[courseId]/course-curriculum`, `teachersubjectlist/[courseId]/course-event`, `teachersubjectlist/[courseId]/course-grades`, `teachersubjectlist/[courseId]/course-reports`, `teachersubjectlist/[courseId]/course-resources`, `teachersubjectlist/[courseId]/course-schedule`, `teachersubjectlist/[courseId]/generate-course-reports`, `teachersubjectlist/[courseId]/manage-course-assignments/[assignmentId]/questions`, `teachersubjectlist/[courseId]/manage-course-assignments/[assignmentId]/submissions`, `teachersubjectlist/[courseId]/manage-course-assignments`, `teachersubjectlist/[courseId]/manage-course-exams/[examId]/questions`, `teachersubjectlist/[courseId]/manage-course-exams/[examId]/submissions`, `teachersubjectlist/[courseId]/manage-course-exams`, `teachersubjectlist/[courseId]/send-message`, `teachersubjectlist/[courseId]/student-course-roster`, `teachersubjectlist/[courseId]/take-course-attendance`, `teachersubjectlist/[courseId]/upload-resources`, `teachersubjectlist`

### Parent pages (11)

`parent-portal`, `parentchildren/[studentId]/academics`, `parentchildren/[studentId]/assignments`, `parentchildren/[studentId]/attendance`, `parentchildren/[studentId]/parentassignment`, `parentchildren/[studentId]/parentschedule`, `parentchildren/[studentId]/schedule`, `parentchildren`, `parentgrades`, `parentmessages`, `parentresources`

### Student pages (9)

`student-exams`, `student-id/[studentId]`, `student-portal`, `studentassignments`, `studentclasses`, `studentgrades`, `studentmessages`, `studentresources`, `studentschedule`

### Office pages (94)

`academic-levels`, `academic-terms`, `academic-years`, `activities`, `assignments/[assignmentId]/grades`, `assignments/[assignmentId]/questions`, `assignments/[assignmentId]/submissions`, `assignments`, `attendance`, `classrooms`, `departments`, `exam-categories`, `exams/[examId]/grades`, `exams/[examId]/questions`, `exams/[examId]/submissions`, `exams`, `fee-expenses`, `fee-invoices`, `fee-items`, `fee-profit-loss`, `fee-structure`, `fee-transactions`, `fee`, `grading-report-card`, `hostel-blocks`, `hostel-fee-management`, `hostel-floor-plan`, `hostel-inventory`, `hostel-maintenance-requests`, `hostel-reports`, `hostel-residents`, `hostel-room-assignments`, `hostel-rooms`, `hostel-staff`, `hostel-visitors`, `inquiries`, `lessons`, `library-acquisitions`, `library-books-categories`, `library-books`, `library-fines`, `library-inventory`, `library-issuance-records`, `library-maintenance`, `library-members`, `library-reports`, `library-reservations`, `library-returns`, `library-suppliers-categories`, `library-suppliers`, `parents`, `play/activity/[activityId]`, `play/drawing/[promptId]`, `play/drawing`, `play/make-friends/[activityId]`, `play/make-friends`, `play`, `play/puzzle-play/[puzzleId]`, `play/puzzle-play`, `play/sing-along/[songId]`, `play/sing-along`, `play/story-time/[storyId]`, `play/story-time`, `report-card/[studentId]`, `report-card/class/[className]`, `results`, `school-driver-incidents`, `school-driver-messages`, `school-driver-profile`, `school-driver-routes/BoardingScreen`, `school-driver-routes/navigation`, `school-driver-routes`, `school-driver-trips/history`, `school-driver-trips`, `school-driver-vehicle/fuel`, `school-driver-vehicle/maintenance`, `school-driver-vehicle`, `school-events/[eventId]/registrations`, `school-events`, `school-reports`, `schoolAnnouncements`, `staff-members`, `students`, `teachers`, `transport-assignments`, `transport-drivers`, `transport-fuel-logs`, `transport-incidents`, `transport-maintenance-records`, `transport-passenger-manifest`, `transport-reports`, `transport-routes`, `transport-schedules`, `transport-vehicles`

### Pages outside the admin (15)

`/school/[slug]/parent`, `/school/[slug]/report-card/[studentId]`, `/school/[slug]/report-card/class/[className]`, `/school/[slug]/student-id/[studentId]`, `/school/[slug]/student/attendance`, `/school/[slug]/student/courses`, `/school/[slug]/student/dashboard`, `/school/[slug]/student`, `/school/[slug]/student/play`, `/school/[slug]/trainer/courses`, `/school/[slug]/trainer/dashboard`, `/school/[slug]/trainer/initiatelecture`, `/school/[slug]/trainer`, `/school/[slug]/trainer/reports`, `/school/[slug]/trainer/students`

### School API (58)

`parent/assignment-details`, `parent/children`, `parent/contact-teacher`, `parent/student-attendance`, `parent/student-classes`, `school/[slug]/parent-ai`, `school/[slug]/parent-mastery`, `school/[slug]/parent-portal`, `school/[slug]/student-ai`, `school/[slug]/student-portal`, `school/academic-progression`, `school/academic-resources`, `school/ai/command`, `school/assignments/submit`, `school/competencies`, `school/grades/amend`, `school/grades/bulk`, `school/grading-policy`, `school/lesson-plans`, `school/mastery-heatmap`, `school/parent-messages`, `school/reports/bulk-zip`, `school/term-closing`, `school/timetable`, `school/welfare`, `student/assignments`, `student/classes`, `student/courses/[id]`, `student/courses`, `student/grades`, `student/schedule`, `student/submit-assignment`, `teacher/academic-levels/[academicLevelId]/attendance`, `teacher/academic-levels/[academicLevelId]/courses`, `teacher/academic-levels/[academicLevelId]/exams`, `teacher/academic-levels/[academicLevelId]/grades`, `teacher/academic-levels/[academicLevelId]/students`, `teacher/academic-levels`, `teacher/class-departments`, `teacher/class-educators`, `teacher/class-events/[id]`, `teacher/class-events`, `teacher/class-parents`, `teacher/class-subjects`, `teacher/courses-for-reports`, `teacher/courses/[courseId]/assignments`, `teacher/courses/[courseId]/attendance-data`, `teacher/courses/[courseId]/enrolled-students`, `teacher/courses/[courseId]/events/[eventId]`, `teacher/courses/[courseId]/events`, `teacher/courses/[courseId]/exams`, `teacher/courses/[courseId]/grades-data`, `teacher/courses/[courseId]/reports`, `teacher/courses/[courseId]`, `teacher/courses/[courseId]/schedule`, `teacher/courses`, `teacher/schedule`, `teacher/teacher-assigned-subjects`

### Admin API used by schools (112)

`admin/academic-levels/[id]`, `admin/academic-levels`, `admin/academic-terms/[id]/activate`, `admin/academic-terms/[id]`, `admin/academic-terms`, `admin/academic-years/[id]/activate`, `admin/academic-years/[id]`, `admin/academic-years/[id]/terms/[termId]/activate`, `admin/academic-years/[id]/terms/[termId]`, `admin/academic-years/[id]/terms`, `admin/academic-years/active`, `admin/academic-years`, `admin/academic-years/session`, `admin/announcements/[id]`, `admin/announcements`, `admin/assignment-questions/[id]`, `admin/assignment-questions`, `admin/assignment-submissions/[id]`, `admin/assignment-submissions`, `admin/assignments/[id]`, `admin/assignments`, `admin/attendance/[deliveryId]`, `admin/attendance/biometric`, `admin/attendance/geofence`, `admin/attendance/manual`, `admin/attendance/monthly-register`, `admin/attendance`, `admin/cbc/broadsheet`, `admin/class-schedules/[id]`, `admin/class-schedules`, `admin/classrooms/[id]`, `admin/classrooms`, `admin/course-assignments/[id]/questions`, `admin/course-assignments/[id]`, `admin/course-assignments/[id]/submissions`, `admin/course-assignments/[id]/submit`, `admin/course-assignments`, `admin/departments/[id]`, `admin/departments/roster`, `admin/departments`, `admin/educators/[id]`, `admin/educators`, `admin/exam-categories/[id]`, `admin/exam-categories`, `admin/exam-questions/[id]`, `admin/exam-questions`, `admin/exam-submissions/[id]`, `admin/exam-submissions`, `admin/exams/[id]/eligible-students`, `admin/exams/[id]`, `admin/exams`, `admin/fee-actions/apply-batch`, `admin/fee-actions`, `admin/fee-invoices`, `admin/fee-items/[id]`, `admin/fee-items`, `admin/fee-structure/[id]`, `admin/fee-structure`, `admin/fee-transactions`, `admin/fees/[id]/payments`, `admin/fees/[id]`, `admin/fees/batch-apply`, `admin/fees/batch`, `admin/fees/invoice/[recordId]`, `admin/fees/receipt/[paymentId]`, `admin/fees`, `admin/grades/[agentId]`, `admin/grades/bulk`, `admin/grades/eligible`, `admin/grades`, `admin/inquiries/[inquiryId]/reply`, `admin/inquiries/[inquiryId]`, `admin/inquiries/[inquiryId]/status`, `admin/inquiries`, `admin/parents/[id]`, `admin/parents`, `admin/report-card/[studentId]`, `admin/report-card/bulk`, `admin/report-card`, `admin/school-ai/generate-assessment`, `admin/school-ai/generate-assignment`, `admin/school-ai/generate-story`, `admin/school-ai/grade-assist`, `admin/school-ai/lesson-plan`, `admin/school-ai/report-comment`, `admin/school-fee-pay-links`, `admin/school-finance/carry-forward-arrears`, `admin/school-finance/send-reminder`, `admin/school-finance/summary`, `admin/school-finance/sync-ancillary`, `admin/school-notifications/whatsapp`, `admin/school-reports/[id]`, `admin/school-reports/[id]/subcategories/[subId]`, `admin/school-reports/[id]/subcategories`, `admin/school-reports`, `admin/school-staff/[id]`, `admin/school-staff/reports`, `admin/school-staff`, `admin/school/send-report-card`, `admin/student-fee-records/[id]/payments`, `admin/student-fee-records/[id]`, `admin/student-fee-records`, `admin/students/[id]/promote`, `admin/students/[id]/repeat`, `admin/students/[id]/report-card`, `admin/students/[id]`, `admin/students/bulk-import`, `admin/students/nemis-export`, `admin/students/promote-bulk`, `admin/students`, `admin/terms/[id]`, `admin/terms`
