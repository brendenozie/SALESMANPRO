# SalesmanPro System Investigation & Remediation Report: Separating School Management (SMS) from Online Education & Courses (LMS)

> **Document Type:** Root-Cause Investigation, Classification Architecture & Controlled Remediation Plan  
> **Status:** Investigation Complete — Awaiting Authorization Before Implementation  
> **Target Subsystems:** Vertical Taxonomy, Dashboard Routing, Sidebar Navigation, Onboarding, Prisma Schema, Backend APIs, AI/Mascot Capabilities, Storefronts & Tenant Migration  
> **Constraint:** Zero destructive migrations, zero bulk tenant reclassifications, zero removal of existing school dashboards prior to review.

---

## Executive Summary

SalesmanPro currently conflates **traditional physical/institutional schools (SMS)** and **online course / digital academy businesses (LMS)** under a single `Company.category` (`"Educational & Online Courses"`) and a single canonical vertical key (`"educational-online-courses"`).

Our investigation of the live database (93 `Company` records) and source code confirms that **all 6 tenants** currently registered under `"Educational & Online Courses"` are actually traditional school entities — most notably **Mount Moriah International School** (`id: 683581bba1bdf6ca3624b530`, `slug: educational-online-courses`), which holds active K-12 records (6 students, 2 parents, 2 educators, 7 academic levels, 5 classrooms, 2 academic years, 6 class schedules, 7 exams, 2 grades) and served as the reference tenant for the 87-route School Administration audit ([SCHOOL_ADMIN_FUNCTIONAL_AUDIT_REPORT.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/school/SCHOOL_ADMIN_FUNCTIONAL_AUDIT_REPORT.md)).

When a school owner (`User.role === "ADMIN"`) accesses `/admin/educational-online-courses`, `resolveVerticalTaxonomy()` in [lib/vertical-dashboard-resolver.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/vertical-dashboard-resolver.ts#L119-L143) classifies `"educational & online courses"` and `courses@v1` as `isOnlineCoursesAcademy = true` and explicitly forces `isPhysicalSchoolCategory = false`. Consequently, [app/admin/[slug]/page.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/admin/[slug]/page.tsx#L803-L861) renders `EducationDashboardClient` (an Online Courses Command Center backed by `getOnlineCoursesDashboardData()` with hardcoded floor values) instead of `PrincipalDashboard` — while `AdminLayout` simultaneously renders the 87-route K-12 School Management sidebar.

Furthermore, while the **School Management System (SMS)** has 87 verified routes and 52 CRUD entities, the **Online Education & Courses (LMS)** backend is largely unbuilt:
- `CourseBuilderClient.tsx` is a 100% hardcoded client-side mock with no API persistence.
- `app/api/admin/course-modules/[id]/route.ts` is a copy-paste duplicate of `course-materials/[id]/route.ts`.
- `CourseEnrollment.studentId` is tightly coupled to the K-12 `Student` model rather than `User`/`Consumer`.
- `Course.code` has a global `@unique` constraint instead of tenant-scoped uniqueness.
- There is no `Certificate` model for online course completion certificates.

---

## 1. Root-Cause Investigation Report

### 1.1 Exact Causal Chain (Why Schools Receive the Online Courses Dashboard)

1. **Shared Category & Missing School Vertical in Onboarding:**
   - [constant/SITE_TYPES.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/constant/SITE_TYPES.ts#L20) and [utils/sitedata.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/utils/sitedata.ts#L158-L162) expose `"Educational & Online Courses"` as the sole education industry option (with variant `"Online Learning"`).
   - The `CompanyCategory` collection in MongoDB contains 46 categories, including `"Educational & Online Courses"` (`69af28abfa48b96dd438952c`), and **no** `"School"`, `"School Management"`, or `"Online Courses"` category.
   - Traditional schools onboarding via `CreateStoreForm` ([components/stores/create/CreateStoreForm/CreateStoreForm.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/stores/create/CreateStoreForm/CreateStoreForm.tsx#L471-L560)) had no choice but to select `"Educational & Online Courses"`.

2. **Website Builder Aliasing Maps Education to `courses@v1`:**
   - [lib/website-builder/registry/aliases.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/website-builder/registry/aliases.ts#L124-L131) maps `"educational"`, `"educational-online-courses"`, `"online-learning"`, and `"courses"` all to `courses@v1` (and `courses-2@v1`, `courses-3@v1`).
   - There is **no** `school@v1` template registered in [lib/website-builder/registry/education.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/website-builder/registry/education.ts) even though `lib/vertical-dashboard-resolver.ts` checks `templateId === "school@v1"`.

3. **Precedence Bug in `resolveVerticalTaxonomy()`:**
   - In [lib/vertical-dashboard-resolver.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/vertical-dashboard-resolver.ts#L119-L143):
     ```ts
     const isOnlineCoursesAcademy =
       templateId === "courses@v1" ||
       templateId === "courses-2@v1" ||
       templateId === "courses-3@v1" ||
       categoryKey === "educational & online courses" ||
       variantLower.includes("online course") ||
       variantLower.includes("courses layout") ||
       effectiveSlug === "educational-online-courses";

     const isPhysicalSchoolCategory =
       !isOnlineCoursesAcademy &&
       (templateId === "school@v1" || ...);
     ```
   - Because `isOnlineCoursesAcademy` is evaluated first and matches `categoryKey === "educational & online courses"`, `effectiveSlug === "educational-online-courses"`, and `templateId === "courses@v1"`, `isPhysicalSchoolCategory` is **always `false`** for any tenant using `"Educational & Online Courses"`.
   - At lines 465–478, `resolveVerticalTaxonomy` returns `verticalKey: "educational-online-courses"` and `menuCategoryType: "Educational & Online Courses"`.

4. **Owner Role Fallthrough in `app/admin/[slug]/page.tsx`:**
   - In [app/admin/[slug]/page.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/admin/[slug]/page.tsx#L504-L511), `isPrincipalLike` is `isPhysicalSchoolCategory || ['PRINCIPAL', 'HEAD_OF_SCHOOL', 'SCHOOL_HEAD', ...].includes(userRole)`.
   - Company owners have `userRole === "ADMIN"` (not `"PRINCIPAL"` or `"SCHOOL_HEAD"`). Because `isPhysicalSchoolCategory` is `false`, `isPrincipalLike` evaluates to `false`.
   - Execution falls through to `verticalComponentMap[taxonomy.verticalKey]` (line 803), which maps `'educational-online-courses'` to `EducationDashboardClient` ([components/admin/EducationDashboardClient.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/admin/EducationDashboardClient.tsx)) and calls `getOnlineCoursesDashboardData(companyId)` ([lib/multi-vertical-dashboard-service.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/multi-vertical-dashboard-service.ts#L1181-L1221)) — which returns hardcoded minimum metrics (`totalCourses >= 12`, `totalStudents >= 240`, `totalInstructors >= 6`, `revenueThisMonth || 38500`).

5. **Split-Brain Between Dashboard Body and Sidebar Navigation:**
   - While the dashboard body renders `EducationDashboardClient` (Online Courses Command Center), [components/AdminLayout.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/AdminLayout.tsx#L138-L144) treats `"Educational & Online Courses"` as a `principalCategory`, and `getMenuItemsFor("ADMIN", "Educational & Online Courses", menus)` renders `allCategoryMenus["Educational & Online Courses"]` from [constant/CATEGORY_MENUS.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/constant/CATEGORY_MENUS.ts#L3227-L3320) — which is the **full K-12 School Management sidebar** (Academic Years, Academic Terms, Parents, Playgroup, Hostels, School Transport, NEMIS, Fee Structures).
   - Thus, schools see an LMS dashboard body with a School Management sidebar, and genuine online course creators would see an LMS dashboard body with a K-12 School Management sidebar.

6. **Classification Root-Cause Summary:**
   - **Shared vertical slug / category:** Yes (`"Educational & Online Courses"` / `educational-online-courses`).
   - **Incorrect dashboard mapping:** Yes (`isOnlineCoursesAcademy` overrides `isPhysicalSchoolCategory`, and `ADMIN` falls through to `EducationDashboardClient`).
   - **Broad conditional checks:** Yes (string matching on `categoryKey`, `variantLower`, and `courses@v1`).
   - **Missing institutional classification:** Yes (`Company` has no `educationModel` or `businessModel` field).
   - **Shared feature registration:** Yes (`CATEGORY_MENUS.ts`, `capabilityRegistry.ts`, `ai-studio/page.tsx`, `STORE_CATEGORY_MAP.ts`).
   - **Incorrect onboarding defaults:** Yes (`SITE_TYPES.ts` and `sitedata.ts` only offer `"Educational & Online Courses"`).
   - **Not exclusively frontend:** Confirmed — `vertical-dashboard-resolver.ts`, `multi-vertical-dashboard-service.ts`, `prisma/schema.prisma`, `schoolAuthContext.ts`, `capabilityRegistry.ts`, and API routes are all involved.

---

## 2. Inventory of Existing Tenants Using `Educational & Online Courses` (Live DB)

A read-only Prisma inspection of all **93** `Company` records in MongoDB identified **6 tenants** with `category: "Educational & Online Courses"`, plus **2 related/legacy education records** (`School Head` and `Fitness & Wellness` using `Course`/`CourseEnrollment`):

| Company ID | Name | Slug | Category | Variant | Owner Role | School Evidence | Course/LMS Evidence |
|---|---|---|---|---|---|---|---|
| `683581bba1bdf6ca3624b530` | **Mount Moriah International School** | `educational-online-courses` | `Educational & Online Courses` | `Online Learning` | `ADMIN` | **6 students, 2 parents, 2 educators, 7 academicLevels, 5 classrooms, 2 academicYears, 6 classSchedules, 7 exams, 2 grades** | 5 courses (used as school subjects), 0 enrollments, 0 modules, 0 lessons |
| `699c1b9e93aaa138e0428083` | **Mount Moriah International School2** | `2educational-online-courses` | `Educational & Online Courses` | `Courses Layout 2` | `ADMIN` | 0 records (name & slug clone of Mount Moriah School) | 0 records |
| `699c1b8a93aaa138e0428082` | **Mount Moriah International School3** | `3educational-online-courses` | `Educational & Online Courses` | `Courses Layout 3` | `ADMIN` | 0 records (name & slug clone of Mount Moriah School) | 0 records |
| `69dea860ca510013073d8aa0` | **1Cheptulu School** | `cheptulu` | `Educational & Online Courses` | `Online Learning` | `ADMIN` | 0 records (name explicitly indicates "School") | 0 records |
| `69dea845ca510013073d8a9f` | **Checptulu School2** | `2cheptulu` | `Educational & Online Courses` | `Courses Layout 2` | `ADMIN` | 0 records (name explicitly indicates "School") | 0 records |
| `69dea89eca510013073d8aa1` | **cheptulu school3** | `cheptulu-3` | `Educational & Online Courses` | `Courses Layout 3` | `ADMIN` | 0 records (name explicitly indicates "School") | 0 records |

### Additional Related Records Observed in DB
- `685086104da288b5c3156e52` — **School Head** (`slug: school-head`, `category: School Head`, `variant: null`, 0 records).
- `683581bba1bdf6ca3624b541` — **Fitness & Wellness** (`slug: fitness-wellness`, `category: Fitness & Wellness`, 1 educator, 1 course, 1 `CourseEnrollment`).
- Legacy/sample categories in `Company`: `Teacher` (1), `Students` (1), `School Head` (1).

---

## 3. Identification of Existing Schools Affected

1. **Confirmed Active Production/Reference School:**
   - **Mount Moriah International School** (`683581bba1bdf6ca3624b530`, `slug: educational-online-courses`): **Directly affected.** Currently receives `EducationDashboardClient` instead of `PrincipalDashboard` when logged in as `ADMIN`.
2. **School Layout Variants / Staging School Tenants (Review-Confirmed Schools):**
   - **Mount Moriah International School2** (`699c1b9e93aaa138e0428083`) and **Mount Moriah International School3** (`699c1b8a93aaa138e0428082`).
   - **1Cheptulu School** (`69dea860ca510013073d8aa0`), **Checptulu School2** (`69dea845ca510013073d8a9f`), **cheptulu school3** (`69dea89eca510013073d8aa1`).
   - All 5 have 0 transactional records; their names indicate traditional schools, while their `variant` (`Courses Layout 2` / `Courses Layout 3` / `Online Learning`) was selected only because no physical school template variant existed.
3. **Pure Online Course Providers Currently in DB:**
   - **Zero** pure online-course tenants currently exist under `"Educational & Online Courses"`.

---

## 4. Complete Dependency Map of the Existing Vertical

| Layer | File / Symbol | Current Coupling |
|---|---|---|
| **Onboarding & Constants** | [constant/SITE_TYPES.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/constant/SITE_TYPES.ts#L20) | Single entry `"Educational & Online Courses"` |
| | [utils/sitedata.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/utils/sitedata.ts#L158-L162) | `"Educational & Online Courses"` → variant `"Online Learning"` |
| | [constant/STORE_CATEGORY_MAP.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/constant/STORE_CATEGORY_MAP.ts#L519-L523) | Maps `"Educational & Online Courses"` to `["Subjects", "Books", "Book Store"]` |
| | [components/stores/create/CreateStoreForm/CreateStoreForm.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/stores/create/CreateStoreForm/CreateStoreForm.tsx#L471-L560) | Matches `CompanyCategory` by name; no `educationModel` selector |
| **Taxonomy & Routing** | [lib/vertical-dashboard-resolver.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/vertical-dashboard-resolver.ts#L119-L143) | `isOnlineCoursesAcademy` hijacks `"educational & online courses"`, `courses@v1..3`, `educational-online-courses` |
| | [app/admin/[slug]/page.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/admin/[slug]/page.tsx#L162-L861) | `verticalComponentMap['educational-online-courses'] = EducationDashboardClient`; calls `getOnlineCoursesDashboardData()` |
| **Navigation & Menus** | [components/AdminLayout.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/AdminLayout.tsx#L138-L184) | `principalCategories` includes `"Educational & Online Courses"` |
| | [constant/CATEGORY_MENUS.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/constant/CATEGORY_MENUS.ts#L3227-L3320) | `"Educational & Online Courses"` holds full 87-route K-12 school menu; `"School Head"` at L8565, `"Head Teacher"` at L8817 |
| **Dashboards & Services** | [components/admin/EducationDashboardClient.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/admin/EducationDashboardClient.tsx) | Links to `/course-builder`, `/teachers`, `/fee-transactions`, `/grading-report-card`, `/calendar` |
| | [lib/multi-vertical-dashboard-service.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/multi-vertical-dashboard-service.ts#L1181-L1221) | `getOnlineCoursesDashboardData()` uses hardcoded floors (`12`, `240`, `6`, `38500`) |
| | [components/admin/PrincipalDashboard.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/admin/PrincipalDashboard.tsx) | Powered by `getSchoolDashboardStats(companyId)` in `lib/school/schoolService.ts` |
| **LMS / Course Routes** | [app/admin/[slug]/course-builder/CourseBuilderClient.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/admin/[slug]/course-builder/CourseBuilderClient.tsx#L44-L110) | Hardcoded mock state; no backend API calls |
| | `app/api/admin/course-modules/[id]/route.ts` | Copy-paste of `course-materials/[id]/route.ts` (wrong model/cache keys) |
| | [app/api/member/my-courses/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/member/my-courses/route.ts#L46-L110) | Reads `FitnessEntitlement` (for consumers) or `CourseEnrollment` (only if `studentId` exists) |
| | [lib/orders/enrollement.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/orders/enrollement.ts#L72-L113) | Creates `CourseEnrollment` using `studentId`, passes `studentId` into `CustomerOrder.consumerId` |
| **Database Schema** | [prisma/schema.prisma](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/prisma/schema.prisma#L336-L355) | `Company` has `category`, `variant`, `companyCategoryId` — no `educationModel` |
| | [prisma/schema.prisma](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/prisma/schema.prisma#L5574-L5803) | `Course.code` is globally `@unique`; `CourseEnrollment` requires `Student`; no `Certificate` model |
| **AI & Mascot** | [lib/ai/mascot/capabilityRegistry.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/ai/mascot/capabilityRegistry.ts#L540-L600) | `education:view_student_records`, `generate_student_report`, `send_parent_report` all allow `"Educational & Online Courses"` |
| | [app/admin/[slug]/ai-studio/page.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/admin/[slug]/ai-studio/page.tsx#L24-L40) | `isEducational` lumps `"Educational & Online Courses"` with `"School"`, `"School Head"`, `"Head Teacher"` |
| | `app/api/admin/school-ai/*` & `lib/school/schoolAuthContext.ts` | Scoped to `SchoolActorRole` (`SCHOOL_ADMIN`, `TEACHER`, `STUDENT`, `PARENT`, `FINANCE`) |
| **Website & Storefront** | [lib/website-builder/registry/education.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/website-builder/registry/education.ts#L190-L260) | Defines `courses@v1`, `courses-2@v1`, `courses-3@v1` (no `school@v1`) |
| | [components/search/TenantStoreBottomNav.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/search/TenantStoreBottomNav.tsx#L81-L91) | Routes `course/education/learning/academy/training` to `basePath: "courses"` |
| **Subscriptions** | [lib/subscriptions/subscription-plans.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/subscriptions/subscription-plans.ts#L192-L455) | Uses `industryModules` (e.g., `"school"`, `"all"`); no `"online-courses"` module key |
| **Tests** | [tests/test-all-27-vertical-dashboards.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/tests/test-all-27-vertical-dashboards.ts#L23-L120) | Asserts `educational-online-courses` → `EducationDashboardClient` |
| | [tests/milestone-activities-pupil-play.test.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/tests/milestone-activities-pupil-play.test.ts#L16-L26) | Uses `slug: "educational-online-courses"` as K-12 school fixture |

---

## 5. Recommended New Classification Architecture

### 5.1 Core Design Principle
Separate **Parent Business Category** (`Education`) from **Operational Business Model** (`educationModel`) and **Vertical Slug / Dashboard Identity**:

```text
Parent Category: "Education" (or legacy "Educational & Online Courses" preserved as alias)
 ├── SCHOOL             → slug/key: "school-management"   → PrincipalDashboard + K-12 SMS Menu
 ├── ONLINE_COURSES     → slug/key: "online-courses"      → OnlineCoursesDashboard + LMS Menu
 ├── TRAINING_INSTITUTE → slug/key: "training-institute"  → TrainingInstituteDashboard + Cohort/Cert Menu
 └── HYBRID             → slug/key: "hybrid-education"    → Modular Workspace (SMS + LMS tabs/modules)
```

### 5.2 Model Definitions & Functional Boundaries

| `EducationModel` | Canonical Vertical Key | Target Users | Core Modules |
|---|---|---|---|
| `SCHOOL` | `school-management` | Primary, secondary, international schools, playgroups/kindergartens | Students, Parents/Guardians, Teachers, Academic Years/Terms, Classrooms/Streams, Timetables, Attendance, Exams, Report Cards, School Fees & Links, Admissions, Playgroup, Hostels, Transport, Library, School AI |
| `ONLINE_COURSES` | `online-courses` | Course creators, digital academies, tutors, coaches selling courses | Course Builder (Modules/Lessons/Video/Downloads), Course Catalog, Learner Enrolments (`User`/`Consumer`), Progress Tracking (`UserProgress`), Quizzes, Certificates, Instructor Profiles, Course Checkout & Subscriptions, Course Analytics, LMS AI |
| `TRAINING_INSTITUTE` | `training-institute` | Vocational, corporate, and professional training providers | Programmes, Cohorts/Intakes, Trainers, Schedules, Assessments, Attendance, Invoices/Receipts, Certificates |
| `HYBRID` | `hybrid-education` | Institutions running both physical school administration and public/online courses | Shared Auth/Billing/Media + explicit module switcher (`School Administration` + `Online Courses`) without duplicating CRUD pages |

**Why `HYBRID` should use composable modules rather than a duplicated dashboard:**
Creating a fourth monolithic dashboard would duplicate 87+ school routes and all LMS routes. Instead, `HYBRID` enables both `school` and `online-courses` capability flags on the tenant, renders a unified overview shell with quick-switchable **School Operations** and **Online Academy** panels, and unions the permitted sidebar sections.

---

## 6. Proposed Database Schema Changes (Non-Destructive)

All changes in [prisma/schema.prisma](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/prisma/schema.prisma) are additive and backward-compatible:

### 6.1 `Company` Classification & Module Entitlements
```prisma
enum EducationModel {
  SCHOOL
  ONLINE_COURSES
  TRAINING_INSTITUTE
  HYBRID
}

// Inside model Company:
educationModel   EducationModel?
educationModules String[] // e.g. ["school", "online-courses"] for HYBRID or granular opt-in
```
- `Company.category` and `Company.slug` are **preserved** (never renamed automatically).

### 6.2 Decoupling Online Courses (LMS) from K-12 `Student`
Because our investigation confirmed the Online Courses backend is currently incomplete, the following additive schema updates are required to support `ONLINE_COURSES` cleanly:
1. **`Course` uniqueness:** Change `code String @unique` (line 5582) to `@@unique([companyId, code])` so multiple academies/schools can use `MATH101` or `PY101` without cross-tenant collisions. Add `courseType CourseType @default(ACADEMIC)` (`ACADEMIC`, `ONLINE_COURSE`, `TRAINING_PROGRAM`) and `isPublicStorefront Boolean @default(false)`.
2. **`CourseEnrollment` learner decoupling:** Make `studentId String? @db.ObjectId` optional, and add `userId String? @db.ObjectId` and `consumerId String? @db.ObjectId` with indexes (`@@index([userId])`, `@@index([consumerId])`) so online learners can enroll directly via `User` or `Consumer` without requiring a K-12 `Student` admission record.
3. **New `CourseCertificate` model:**
   ```prisma
   model CourseCertificate {
     id             String   @id @default(auto()) @map("_id") @db.ObjectId
     certificateNo  String   @unique
     companyId      String   @db.ObjectId
     courseId       String   @db.ObjectId
     enrollmentId   String?  @db.ObjectId
     userId         String?  @db.ObjectId
     studentId      String?  @db.ObjectId
     recipientName  String
     courseTitle    String
     issuedAt       DateTime @default(now())
     revokedAt      DateTime?
     metadata       Json?
     @@index([companyId])
     @@index([courseId])
     @@index([userId])
   }
   ```
4. **Online Course Backend Endpoints to Build (Phase 2/3 of Remediation):**
   - `GET/POST /api/admin/lms/courses` & `PATCH/DELETE /api/admin/lms/courses/[id]` (or extending `/api/admin/courses` with `courseType` filter).
   - Fix `app/api/admin/course-modules/[id]/route.ts` to operate on `prisma.module` (currently a copy-paste of `course-materials`).
   - `POST/PATCH/DELETE /api/admin/course-lessons` & `/api/admin/course-lessons/[id]`.
   - `POST /api/lms/progress` (updates `UserProgress` + recalculates `CourseEnrollment.progress`).
   - `POST /api/lms/certificates/issue` & `GET /api/lms/certificates/verify/[certificateNo]`.
   - Fix `lib/orders/enrollement.ts` to bind `CourseEnrollment` to `userId`/`consumerId` (or `studentId` when present) and activate enrollment on payment webhook confirmation.
   - Replace hardcoded mock state in `app/admin/[slug]/course-builder/CourseBuilderClient.tsx` with real API persistence.

---

## 7. Existing Tenant Migration Strategy

### 7.1 Evidence-Based Classification Rules
Never classify by `Company.slug` or `Company.category` alone. Score each tenant using database evidence:
- **Strong School Signals:** `students > 0`, `parents > 0`, `academicLevels > 0`, `classrooms > 0`, `academicYears > 0`, `exams > 0`, `feeStructures > 0`, `schoolFeePaymentLinks > 0`, or company name matching `/school|academy|high school|primary|kindergarten|daycare/i` with zero LMS modules/lessons.
- **Strong Online Course Signals:** `courses > 0` with `modules > 0` or `lessons > 0`, `CourseEnrollment` tied to purchases (`orderId != null`), `academicLevels === 0 && parents === 0 && classrooms === 0`.
- **Hybrid Signals:** Both strong school signals (`students > 0 && academicLevels > 0`) AND public paid online courses (`modules > 0 && Course.price > 0`).
- **Ambiguous / Empty Tenants:** 0 operational records -> flag for manual review before bulk assignment (or use explicit name/owner confirmation).

### 7.2 Tenant-by-Tenant Migration Assessment (Live DB)

| Tenant ID | Name | Slug | Current Category / Variant | Evidence | Recommended `educationModel` | Action |
|---|---|---|---|---|---|---|
| `683581bba1bdf6ca3624b530` | Mount Moriah International School | `educational-online-courses` | `Educational & Online Courses` / `Online Learning` | 6 students, 2 parents, 2 educators, 7 academicLevels, 5 classrooms, 2 academicYears, 7 exams, 2 grades | **`SCHOOL`** | Auto-classify as `SCHOOL` (preserve slug `educational-online-courses` & ID) |
| `699c1b9e93aaa138e0428083` | Mount Moriah International School2 | `2educational-online-courses` | `Educational & Online Courses` / `Courses Layout 2` | 0 records; School name | **`SCHOOL` (Review)** | Confirm with owner (`brendenozie@gmail.com`) → set `SCHOOL` |
| `699c1b8a93aaa138e0428082` | Mount Moriah International School3 | `3educational-online-courses` | `Educational & Online Courses` / `Courses Layout 3` | 0 records; School name | **`SCHOOL` (Review)** | Confirm with owner → set `SCHOOL` |
| `69dea860ca510013073d8aa0` | 1Cheptulu School | `cheptulu` | `Educational & Online Courses` / `Online Learning` | 0 records; School name | **`SCHOOL` (Review)** | Confirm with owner → set `SCHOOL` |
| `69dea845ca510013073d8a9f` | Checptulu School2 | `2cheptulu` | `Educational & Online Courses` / `Courses Layout 2` | 0 records; School name | **`SCHOOL` (Review)** | Confirm with owner → set `SCHOOL` |
| `69dea89eca510013073d8aa1` | cheptulu school3 | `cheptulu-3` | `Educational & Online Courses` / `Courses Layout 3` | 0 records; School name | **`SCHOOL` (Review)** | Confirm with owner → set `SCHOOL` |
| `685086104da288b5c3156e52` | School Head | `school-head` | `School Head` / `null` | 0 records; Legacy category | **`SCHOOL`** | Set `SCHOOL` |
| `683581bba1bdf6ca3624b541` | Fitness & Wellness | `fitness-wellness` | `Fitness & Wellness` / `Gym & Fitness` | 1 course, 1 enrollment (non-education vertical) | `null` (Keep Fitness) | Do not migrate; keep `Fitness & Wellness` |

### 7.3 Migration Invariants
1. **Preserve all IDs, slugs, ownership (`userId`), domains (`domain`), and `Website` configs.**
2. **Idempotent dry-run + apply script:** Log every tenant's previous `(category, variant, educationModel)` to a rollback snapshot JSON/collection before writing `educationModel`.
3. **Zero data loss:** Students, parents, teachers, courses, enrollments, payments, and media remain untouched.

---

## 8. Dashboard Routing & Permission Remediation Plan

### 8.1 Authoritative Resolution Order in `resolveVerticalTaxonomy()`
1. **Explicit `company.educationModel` takes absolute precedence** over `category`, `variant`, `templateId`, and `slug`:
   - `SCHOOL` → `verticalKey: "school-management"`, `menuCategoryType: "School Management"`, `isPhysicalSchoolCategory: true`, `isOnlineCoursesAcademy: false`.
   - `ONLINE_COURSES` → `verticalKey: "online-courses"`, `menuCategoryType: "Online Courses"`, `isOnlineCoursesAcademy: true`, `isPhysicalSchoolCategory: false`.
   - `TRAINING_INSTITUTE` → `verticalKey: "training-institute"`, `menuCategoryType: "Training Institute"`.
   - `HYBRID` → `verticalKey: "hybrid-education"`, `menuCategoryType: "Hybrid Education"`.
2. **Legacy Fallback (when `educationModel` is `null`):**
   - If `categoryKey` is `"educational & online courses"` and `educationModel` is `null`, **do not** blindly route to `EducationDashboardClient`. Instead, check `school@v1` / school categories or default legacy `"educational & online courses"` tenants safely to `SCHOOL` (or a safe classification banner) until classified, while explicit `courses@v1` + new `ONLINE_COURSES` tenants route to `ONLINE_COURSES`.

### 8.2 Dashboard & Sidebar Separation
- **`app/admin/[slug]/page.tsx`:**
  - Map `'school-management'` (and `'school-principal'`) → `PrincipalDashboard`.
  - Map `'online-courses'` → `EducationDashboardClient` (renamed/aliased to `OnlineCoursesDashboardClient` with real `getOnlineCoursesDashboardData()` metrics — removing hardcoded `12`, `240`, `6`, `38500` floors).
  - Map `'training-institute'` → `TrainingInstituteDashboardClient` (or configured `OnlineCoursesDashboardClient` variant).
  - Map `'hybrid-education'` → `HybridEducationDashboardClient` (shared header + module switcher between School Operations & Online Courses).
- **`constant/CATEGORY_MENUS.ts` & `components/AdminLayout.tsx`:**
  - Create distinct menu keys: `"School Management"` (the 87-route K-12 SMS menu), `"Online Courses"` (Dashboard, Website Builder, Course Builder, Course Catalog, Modules & Lessons, Course Materials, Enrollments, Learners, Instructors, Quizzes, Certificates, Course Sales/Transactions, Analytics, AI Studio), `"Training Institute"`, and `"Hybrid Education"`.
  - Keep `"Educational & Online Courses"` in `CATEGORY_MENUS.ts` as a backward-compatible alias pointing to `"School Management"` until all legacy tenants are migrated.
- **Backend & URL Guard Enforcement:**
  - Enforce `educationModel` checks in API routes (`assertEducationModel(companyId, ["SCHOOL", "HYBRID"])` for K-12-only endpoints like NEMIS export, hostels, school transport, parent-report dispatch; `assertEducationModel(companyId, ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"])` for LMS endpoints).
  - Ensure `AdminLayout` and Next.js server page components block direct URL navigation to disallowed vertical routes (e.g., an `ONLINE_COURSES` tenant visiting `/admin/[slug]/hostel-blocks` or `/admin/[slug]/nemis-export` receives a clean 403/redirect).
  - **Desktop, Mobile & Android:** All routing is server-driven via `resolveVerticalTaxonomy` and `Company.educationModel`, ensuring consistent behavior across desktop web, mobile responsive views, and Android WebView/API clients. `SUPER_ADMIN` retains global override access.

---

## 9. Onboarding & Business Configuration Plan

Update `SITE_TYPES`, `sitedata.ts`, `CompanyCategory`, and `CreateStoreForm.tsx`:
- Present **Education** as a clear parent category with an explicit **Operating Model** selector (`educationModel`):
  1. **School / Educational Institution (`SCHOOL`)** — Primary, secondary, international schools, playgroups.
  2. **Online Courses / Digital Academy (`ONLINE_COURSES`)** — Course creators, digital academies, tutors.
  3. **Training Institute (`TRAINING_INSTITUTE`)** — Cohorts, workshops, professional certifications.
  4. **Hybrid Education Business (`HYBRID`)** — Physical school + online course delivery.
- Selecting `educationModel` automatically sets:
  - Default `website.templateKey` (`school@v1` for `SCHOOL`, `courses@v1` for `ONLINE_COURSES`).
  - Default `educationModules` and `StoreCategory` mappings.
  - Default dashboard, sidebar menu, AI capabilities, and onboarding checklist.

---

## 10. AI & Automation Separation Recommendations

1. **Mascot Capability Registry ([lib/ai/mascot/capabilityRegistry.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/ai/mascot/capabilityRegistry.ts#L540-L600)):**
   - Replace `"Educational & Online Courses"` in `education:view_student_records`, `education:generate_student_report`, and `education:send_parent_report` with `["School", "Schools", "School Management", "Hybrid Education"]` (or filter by `company.educationModel`).
   - Add dedicated LMS capabilities (`lms:create_course_outline`, `lms:summarize_enrollments`, `lms:learner_engagement_report`, `lms:issue_certificates`) scoped to `["Online Courses", "Training Institute", "Hybrid Education"]`.
2. **AI Studio ([app/admin/[slug]/ai-studio/page.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/admin/[slug]/ai-studio/page.tsx#L24-L40)):**
   - Pass `educationModel` (`"SCHOOL" | "ONLINE_COURSES" | "TRAINING_INSTITUTE" | "HYBRID"`) rather than a boolean `isEducational`.
   - `SCHOOL` sees Academic AI (lesson plans, CBC assessments, report comments, story time). `ONLINE_COURSES` sees Course Creator AI (course outlines, quiz generation, marketing copy, learner engagement).
3. **School AI APIs (`app/api/admin/school-ai/*`):**
   - Require `educationModel in ["SCHOOL", "HYBRID"]` inside `resolveSchoolActorContext()` in [lib/school/schoolAuthContext.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/school/schoolAuthContext.ts), while preserving shared AI credit accounting (`enforceAiStudioAccess`).

---

## 11. Risk Assessment & Rollback Strategy

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Existing school loses access to K-12 routes | Medium | High | Preserve `Company.slug` & `category`; default unmigrated `"Educational & Online Courses"` with school records to `SCHOOL`; keep `"Educational & Online Courses"` menu alias during transition |
| Ambiguous tenant misclassified as `ONLINE_COURSES` | Low | High | Evidence-based dry-run; require manual review for 0-record tenants |
| `Course.code` unique constraint migration fails on duplicates | Low | Medium | Audit existing `Course.code` values before changing `@unique` to `@@unique([companyId, code])` |
| Existing E2E tests fail (`test-all-27-vertical-dashboards.ts`) | High | Low | Update test assertions in same PR as resolver change to test both `SCHOOL` and `ONLINE_COURSES` |
| Stale Redis/LRU cache (`findCompanyCached`) | Medium | Medium | Invalidate company cache keys on migration and `educationModel` updates |

**Rollback Strategy:**
1. **Schema Rollback:** `educationModel` is nullable and additive — rolling back application code ignores the field with zero data loss.
2. **Data Rollback:** Migration script writes a pre-migration JSON snapshot (`companyId`, `category`, `variant`, `educationModel`) allowing 1-command restoration.
3. **Feature Flag Rollback:** Gate `resolveVerticalTaxonomy` `educationModel` routing behind an environment/config flag if needed during staged rollout.

---

## 12. Testing & Regression Matrix (20 Scenarios)

Every scenario must be tested on **both newly created and migrated tenants**:

| # | Scenario | Expected Outcome |
|---|---|---|
| 1 | New school registration (`SCHOOL`) | Onboarding sets `educationModel: "SCHOOL"`; lands on `PrincipalDashboard` + SMS sidebar |
| 2 | Existing school migration (Mount Moriah) | Slug `educational-online-courses` preserved; `PrincipalDashboard` + all 87 SMS routes intact |
| 3 | New online academy registration (`ONLINE_COURSES`) | Lands on `OnlineCoursesDashboard`; LMS sidebar only (no Hostels/Parents/NEMIS) |
| 4 | Existing course provider | Retains courses, modules, lessons, enrollments, and revenue history |
| 5 | Training institute registration (`TRAINING_INSTITUTE`) | Cohort/training dashboard and certification workflows |
| 6 | Hybrid education business (`HYBRID`) | Combined module switcher; both SMS and LMS capabilities accessible |
| 7 | School administrator login (`ADMIN`/`PRINCIPAL`) | `PrincipalDashboard` + full SMS permissions |
| 8 | Teacher login (`TEACHER`/`EDUCATOR`) | `TutorDashboard` + assigned classes/subjects only |
| 9 | Parent login (`PARENT`) | `ParentDashboard` + linked children only |
| 10 | Student login (`STUDENT`/`JUNIOR`/`SENIOR`) | `StudentDashboard` / `PlaygroupDashboard` |
| 11 | Online instructor login | Instructor/LMS course management; blocked from K-12 school admin |
| 12 | Online learner login | `my-courses` portal, lesson player, progress, certificates; blocked from K-12 student portal |
| 13 | Super-admin access | Unhindered access across all verticals and tenant switching |
| 14 | Subscription & feature entitlements | `school` vs `online-courses` `industryModules` enforced by `filterTiers` & APIs |
| 15 | Direct dashboard URL access | `/admin/[slug]/hostel-blocks` blocked for `ONLINE_COURSES`; `/course-builder` blocked for `SCHOOL` |
| 16 | Desktop & mobile dashboard rendering | Responsive layout & bottom/drawer nav match `educationModel` |
| 17 | Android application compatibility | API responses & WebView routes respect `educationModel` |
| 18 | Existing storefront compatibility | `/site/[slug]/courses` and custom domains render without regression |
| 19 | Existing payment & enrollment workflows | School fee pay links & online course checkout-to-enrollment both succeed |
| 20 | Tenant isolation & authorization | Cross-tenant `companyId` queries return 403/404 |

---

## 13. Architecture Scoring Framework (Current vs. Proposed)

| Assessment Area | Weight | Current Score | Proposed Score | Justification |
|---|---:|---:|---:|---|
| Business classification architecture | 15 | 3 / 15 | 14 / 15 | **Current:** Single overloaded category string + precedence bug. **Proposed:** Explicit `EducationModel` enum decoupled from `Company.category` and `slug`. |
| Dashboard separation and routing | 15 | 4 / 15 | 14 / 15 | **Current:** Schools hijacked by `EducationDashboardClient`; split-brain with SMS sidebar. **Proposed:** Deterministic `educationModel` → dashboard & menu mapping. |
| Backward compatibility | 15 | 6 / 15 | 15 / 15 | **Current:** Broke Mount Moriah's dashboard on `ADMIN` login. **Proposed:** Preserves IDs, slugs, domains, records, and legacy aliases. |
| Database and migration safety | 15 | 5 / 15 | 14 / 15 | **Current:** Global `Course.code @unique`; `CourseEnrollment` locked to `Student`; no `Certificate`. **Proposed:** Additive schema changes + snapshot-backed dry-run migration. |
| Role and permission enforcement | 10 | 5 / 10 | 9 / 10 | **Current:** `schoolAuthContext` strong for SMS, missing `educationModel` guard & LMS roles. **Proposed:** Backend `assertEducationModel` + route guards. |
| Onboarding experience | 10 | 3 / 10 | 9 / 10 | **Current:** Only `"Educational & Online Courses"` offered. **Proposed:** Explicit 4-way Education operating model selector. |
| AI and automation separation | 10 | 4 / 10 | 9 / 10 | **Current:** Mascot & AI Studio lump schools and online courses together. **Proposed:** Model-scoped mascot capabilities & AI Studio modes. |
| Performance and maintainability | 5 | 3 / 5 | 5 / 5 | **Current:** Hardcoded mock fallbacks & duplicated `course-modules` route. **Proposed:** Real queries, clean service boundaries. |
| Regression and security testing | 5 | 2 / 5 | 5 / 5 | **Current:** `test-all-27-vertical-dashboards.ts` codifies the bug. **Proposed:** 20-scenario E2E matrix covering SMS, LMS, Training, and Hybrid. |
| **TOTAL** | **100** | **35 / 100** | **94 / 100** | **+59 point architectural improvement** |

---

## 14. Before-and-After Architecture Comparison

| Dimension | Before (Current) | After (Proposed) |
|---|---|---|
| **Classification Field** | `Company.category` = `"Educational & Online Courses"` | `Company.category` = `"Education"` (or legacy) + `Company.educationModel` (`SCHOOL` \| `ONLINE_COURSES` \| `TRAINING_INSTITUTE` \| `HYBRID`) |
| **Mount Moriah (`ADMIN`)** | Routed to `EducationDashboardClient` (LMS mock metrics) + SMS sidebar | Routed to `PrincipalDashboard` + SMS sidebar (`SCHOOL`) |
| **Online Course Creator** | Sees K-12 SMS sidebar; `CourseBuilderClient` is a hardcoded mock | Sees `OnlineCoursesDashboard` + LMS sidebar + real Course/Module/Lesson/Certificate APIs |
| **Enrollment Model** | `CourseEnrollment` requires K-12 `Student` | `CourseEnrollment` supports `Student`, `Consumer`, or `User` |
| **AI & Mascot** | Shared `"Educational & Online Courses"` category check | Separate SMS AI (academic/parents/fees) and LMS AI (courses/engagement/sales) |

---

## 15. Prioritised Implementation Roadmap

1. **Phase 1 — Schema & Classification Foundation (Non-Breaking):**
   - Add `EducationModel` enum and `educationModel` / `educationModules` to `Company` in `prisma/schema.prisma`.
   - Relax `Course.code` to `@@unique([companyId, code])`; make `CourseEnrollment.studentId` optional and add `userId`/`consumerId`; add `CourseCertificate`.
2. **Phase 2 — Evidence-Based Tenant Migration (Dry-Run + Review + Apply):**
   - Run read-only audit & snapshot export.
   - Classify Mount Moriah International School (`683581bba1bdf6ca3624b530`) as `SCHOOL`; confirm the 5 staging school tenants with owner; verify cache invalidation.
3. **Phase 3 — Resolver, Dashboard & Sidebar Separation:**
   - Update `lib/vertical-dashboard-resolver.ts` to prioritize `company.educationModel`.
   - Update `app/admin/[slug]/page.tsx`, `components/AdminLayout.tsx`, and `constant/CATEGORY_MENUS.ts` (`"School Management"`, `"Online Courses"`, `"Training Institute"`, `"Hybrid Education"`).
4. **Phase 4 — Online Courses (LMS) Backend & Course Builder Remediation:**
   - Fix `app/api/admin/course-modules/[id]/route.ts`, wire `CourseBuilderClient.tsx` to real APIs, remove hardcoded metric floors in `getOnlineCoursesDashboardData()`, implement `UserProgress` + `CourseCertificate` APIs, and fix `lib/orders/enrollement.ts`.
5. **Phase 5 — Onboarding, AI Separation & Backend Route Guards:**
   - Update `SITE_TYPES.ts`, `sitedata.ts`, `CreateStoreForm.tsx`, `capabilityRegistry.ts`, `ai-studio/page.tsx`, and add `assertEducationModel` guards.
6. **Phase 6 — Verification & Regression Suite:**
   - Update `tests/test-all-27-vertical-dashboards.ts` and execute the full 20-scenario test matrix.
