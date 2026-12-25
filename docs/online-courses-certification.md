# Online courses: audit and certification

2026-12-25. Verified by `npm run test:online-courses`: 32 checks through the real API routes and a real local database, with invented academies and people.

**Seen by hand**, on a demo academy: theme 1 in light and dark; the course page; enrolling from signed out, through sign-in and back; the player, with progress kept after a refresh and one certificate at the end; every tab of the learner's account; the checkout page at phone size; theme 3's course section in dark; theme 2's opening section in dark.

**Not seen by hand**: the admin and instructor screens, the new assessments screen among them; theme 2's course section with its styling; `/courses/about` and `/courses/verify`; a downloaded certificate PDF; a failed payment in the browser. The preview server kept running out of memory. The rules behind all of these are covered by the automated checks, their appearance is not.

Three words are used below, and they are not the same:

- **Implemented**: the code exists.
- **Tested**: an automated check runs it through the real API and database.
- **Seen**: it was used by hand in a browser.

## A. Routes

An online academy is a company whose education model is `ONLINE_COURSES` or `TRAINING_INSTITUTE` (`isCourseBusiness` in `lib/lms/courseBusiness.ts`). `HYBRID` keeps the school's website and gets the learning features.

| Area | Address |
| --- | --- |
| Website, three themes (`courses@v1`, `courses-2@v1`, `courses-3@v1`) | `/`, `/courses/products` (catalogue), `/courses/products/[id]`, `/courses/categories`, `/courses/about`, `/courses/contact`, `/courses/helpcenter`, `/courses/verify` (new: check a certificate) |
| Joining and paying | `/courses/login`, `/courses/signup`, `/courses/checkout` |
| Learner | `/courses/profile` (account), `/courses/learn/[courseId]` (new: player) |
| Main admin | `/admin/[slug]` (dashboard), `orders`, `companyPaymentsDashboard`, `invoices`, `reviews`, `promotions`, `packages`, `messages`, `notifications`, `settings`, `website-builder` |
| Courses admin | `/admin/[slug]/courses`, `course-builder`, `course-materials`, `course-assignments`, `enrollments`, `certificates`, `learning-paths` (live sessions), `discussions`, `payouts`, `teachers`, `learn/[courseId]` (preview) |
| Instructor | `/admin/[slug]` shows the instructor's own dashboard; the same course pages, limited to their courses |
| Learner API | `/api/lms/enroll`, `checkout`, `checkout/status`, `my-access`, `progress`, `quizzes/submit`, `certificates`, `reviews`, `discussions`, `ai`; `/api/site/[slug]/me/courses` |
| Staff API | `/api/lms/enrollments`, `assessments`, `submissions`, `announcements`, `sessions-paths`, `payouts`, `courses/[courseId]/analytics`, `courses/[courseId]/review`; `/api/admin/courses`, `course-modules`, `course-lessons`, `course-materials` |

Both admin paths read the same tables. There is no second copy of a course, learner or payment.

```mermaid
flowchart LR
  W[Website: catalogue, course, checkout] --> P["/api/lms/checkout"] --> G[M-Pesa or card]
  G --> S[syncAuthoritativePayment] --> E[(CourseEnrollment)]
  E --> L[Learner: player, account]
  L --> R["/api/lms/progress, quizzes, discussions, reviews"] --> E
  A[Admin and instructors] --> T["/api/lms staff routes, /api/admin/course*"] --> E
  E & R & T --> N[NotificationService: learner, instructor, admin]
  E --> D[Dashboard, enrolments, payouts]
```

## B. What was found and corrected

### P0, security and money

| Found | Now |
| --- | --- |
| Anyone with an admin or instructor role at any business could enrol in another academy's paid course for free | Staff rights count only in the course's own company (B6) |
| A store's customer could list every learner's name and email, and mark or reactivate their own enrolment without paying. Payouts, live sessions and course status were open the same way | Staff routes need school or finance permissions and refuse customers (F1) |
| Progress and certificates were given without an enrolment. A learner could put any name on a certificate, or claim with someone else's enrolment | Enrolment required; name, course and completion come from our records (C2, C3) |
| The first learner to ask a question in an academy with no instructor was made an instructor, which opened the academy to them | Recorded under the owner (E1) |
| Course analytics, and submitted work by id, could be read across companies | Scoped (F2) |
| A certificate PDF could be opened by any account not tied to a business | The learner's own, or the academy's staff (C4) |
| A withdrawn learner kept access through the grant behind their enrolment | Both end together (F3) |

### P1, broken workflows

| Found | Now |
| --- | --- |
| Paying customers could not open their course: the player was only in the admin, which refuses customers | Player and account on the website |
| Learners without a store account, or with one elsewhere, were refused by quizzes, Q&A, reviews and progress | Work for any signed-in learner (B6, C1) |
| The course list showed shop products with a broken picture address | Shows courses, with search, category, level, price, order and pages (A1, A2) |
| Drafts were sent to visitors' browsers | Only courses on sale (A1) |
| The sign-up page took a password and did nothing with it. The sign-in page took only a school's six-digit code | Both lead to the platform's sign-in; the code still works |
| After paying, nobody was told anything, and a card payment ended on an unrelated page | The checkout waits for the gateway and says what happened; learner and academy are told (B1 to B3) |
| A refused M-Pesa prompt was reported as sent | Says nothing was charged, and frees the coupon (B2) |
| Quizzes and assignments could not be created, answered in writing, or marked | New screen and API (D1, D2) |
| Certificates were issued without the required quizzes, and a withdrawn one came back at the next lesson | One rule for finishing (C3, C4) |
| A second certificate issued by hand returned the first person's | Each person gets their own (C5) |
| Instructors could publish, price and delete any course | Their own courses only, with review before publishing (G1, G2) |
| "Reset progress" came undone at the next lesson | Clears the lessons too (F3) |
| YouTube and Vimeo lessons showed a black box | Played with their own player (C7) |
| Course materials needed an instructor chosen as uploader | Optional |

### P2 and P3

- Orders for several courses were counted in full for each one, in the dashboard and in instructor payouts (B4).
- "Active learners" left out everyone who had started. Pending payments were always zero. Live sessions listed past ones (F4, E2).
- The website claimed 5,000+ students, accreditation, Cambridge and I.B.O. partnership, 4.9 stars from 1.2k reviews and more. An academy now shows its own figures or nothing (A4).
- About 20 buttons did nothing and several links led to missing pages. They work, or are not shown.
- The footer showed an address in Nairobi to academies that had not entered one.
- Help, Privacy, Terms, Refunds, Cart, Shipping and Track Order could not be displayed. Academies have working pages; other stores' versions can be displayed again.
- The builder's own "Courses" links showed the home page again. They lead to the catalogue.
- The enquiry form never said whether the message was sent. This form is shared with schools.
- Learners can review a course once, and an academy can remove a review (E3).
- An academy can describe level, audience, outcomes, requirements, questions, category and duration of a course.
- Dark mode: 400 light-only colours in the three themes have a dark partner, and a dark brand colour used for words becomes a light tint of itself. There was no separate switch to remove.

## C. Who hears about what

| Event | Learner | Instructor | Admin |
| --- | --- | --- | --- |
| Enrolled, paid or free | In the app and by email | In the app | In the app |
| Payment failed or cancelled | On the checkout page and in their payments | | In the app |
| Question asked | | In the app | In the app |
| Question answered | In the app and by email | | |
| Work handed in | | In the app | In the app |
| Work marked | In the app and by email, with feedback | | |
| New quiz, live session, announcement | In the app and by email | | |
| Certificate | In the app and by email | In the app | In the app |
| Course sent for review, approved or returned | | In the app | In the app |
| No progress after 7 and 14 days | In the app (existing daily job) | | |

All of it uses the platform's NotificationService. The tests check that each event is raised for the right people. **Delivery by a live mail server was not tried.**

## D. Editing in the website builder

New wording on the catalogue, account and course pages can be changed by clicking it. The sections of the three themes keep their settings in the builder. Course cards show the course itself, which is edited in Courses.

## E. School management

Shared parts that changed, and why schools are unaffected:

| Shared part | Protection |
| --- | --- |
| `/api/admin/courses`, `course-modules`, `course-lessons` | Instructor limits apply only when the company is an academy (H1) |
| Course themes | Wording and data change only for academies; a school's page still shows its own content (A4). Schools also get the dark colours, corrected links and the enquiry form's answer |
| `lib/digital-products/unified-access-service.ts` | Same enrolment; the message is sent only by academies |
| `/api/documents/.../pdf` | Only certificates of online courses |
| `lib/rbac/routePolicies.ts` | Two page rules added (`enrollments`, `discussions`), which schools do not use |
| `prisma/schema.prisma` | One optional field |

Run on throwaway databases, all passing: education separation (5), education hardening (20), school role routing (11), school dashboard (5), parent and student portals (13), school documents (16), tenant isolation (6), learning engine (28), staff access to every course, class, exam, student and academic route (442 calls), staff permissions (32), admin pages (14), route access (21), themes (53), open routes, payment bypass (23), benefits (10), gyms (33).

`tests/tenant-store-bottom-nav-routes.test.ts` fails at the `contracts` folder, as it did before. School screens were not opened by hand.

## F. Outstanding

**Needed before relying on it**

1. Run `npx prisma db push` for `Course.publicInfo`.
2. One real M-Pesa and one real card payment, and one real email, on the live system.
3. Open the admin and instructor screens once by hand.

**Missing, not essential**

- Recurring subscriptions to courses. Packages exist; a monthly course plan does not.
- Time limits and attempt limits on quizzes.
- Reviews, live sessions and payouts are kept as AI task records, as before. They work, but deserve their own tables if an academy grows past a few thousand.
- The school sign-up page (`/courses/signup` for schools) still pretends to register people. Left alone because schools were out of scope.

## G. Scores

Judged from the evidence above. Points are held back mainly for what has not been tried live.

| Area | Score | Held back for |
| --- | --- | --- |
| Public website | 88 | Theme photographs are stock pictures until the academy adds its own |
| Discovery and conversion | 86 | No live payment tried |
| Learner experience | 87 | No quiz timer; no offline viewing |
| Instructor and staff | 82 | Rules tested, screens not used by hand |
| Main admin | 82 | Screens not used by hand; reviews and testimonials are two lists |
| Courses admin | 83 | Screens not used by hand |
| Backend integration | 91 | |
| Payment and enrolment | 88 | Gateways were simulated |
| Communication | 82 | Delivery by live email not tried |
| Security and tenant isolation | 91 | No outside review |
| Interface | 80 | Admin and instructor screens not seen by hand |
| Light and dark | 85 | Seen on part of the pages |

## H. Certification

**READY WITH LIMITATIONS.** An academy can publish, sell, teach, mark and certify without any school structure, and the whole path is tested from end to end with simulated gateways. It becomes READY after one real payment of each kind, one delivered email, and a walk through the admin and instructor screens.
