# SALESMANPRO — REPAIR & IMPROVEMENT ROADMAP (PHASE 4 CHANGE PLAN)

**Date:** 2026-11-26  
**Status:** **BATCH 1 (`REP-001`–`REP-004`) & BATCH 2B/RUNTIME (`REP-007`, `REP-008`, Baby `PromoSection`) IMPLEMENTED & VERIFIED** (`45/45` theme-ecosystem, `21/21` route-access, `6/6` SEO, `0` Ghuba files touched). `REP-005` (`ADV-002`) held pending explicit approval; `REP-006`, `REP-009`, `REP-010` queued next.  
**Ghuba Protection:** All items below have explicit Ghuba impact assessments. Items touching shared Ghuba infrastructure are marked **PROHIBITED PENDING EXPLICIT APPROVAL**.

---

## Batch 1 — P0 Security, Tenant Isolation & Payment Integrity (MANDATORY RELEASE GATE)

### REP-001: Close Unauthenticated Event Checkout `PAID` Bypass & Cross-Event Ticket Injection
- **Problem:** Public unauthenticated callers can pass `paymentMethod: "cash" | "card" | "pos" | "in_person"` to `POST /api/events/checkout` and immediately receive `PAID` status with scannable QR tickets; ticket lookup does not validate `eventId` or `companyId`.
- **Expected Responsibility:** `events@v1` must only issue `PAID` tickets after server-verified online payment or authenticated store-staff POS collection, and must only allow tickets belonging to the requested `eventId` and `companyId`.
- **Observed Behaviour:** `app/api/events/checkout/route.ts` (`requireAuth: false`) marks `paymentStatus: "PAID"` on `cash`/`pos` without checking staff session, and queries `eventTicket.findMany({ where: { id: { in: ticketIds } } })` unscoped.
- **Root Cause:** POS box-office payment branches were placed inside the public storefront checkout handler without verifying an authenticated store-staff session.
- **Required Change:**
  1. Validate `dbTicket.eventId === eventId` and `(!companyId || dbTicket.companyId === companyId)` on every requested ticket.
  2. For `cash`/`card`/`pos`/`in_person`, verify an authenticated staff session (`ADMIN`, `STAFF`, `CASHIER`, `SUPER_ADMIN`) whose `companyId` matches the event's `companyId`; otherwise return `401`/`403`.
- **Affected Components:** `app/api/events/checkout/route.ts`.
- **Tenant Impact:** `events@v1` stores and box-office POS staff.
- **Ghuba Impact:** **NONE** — isolated to `app/api/events/checkout/route.ts`; `lib/payments/paystack.ts` untouched.
- **Acceptance Criteria:** Public caller sending `paymentMethod: "cash"` receives `401`; cross-event `ticketId` receives `400`/`404`; authenticated store staff POS sale succeeds; online M-Pesa/Paystack checkout remains `PENDING` until webhook verification.
- **Verification:** Add automated negative tests in `tests/theme-ecosystem-integrity-audit.test.ts` + live API verification.
- **Regression:** Free-ticket (`0` KES) bypass and authenticated POS ticket sales continue working.
- **Performance Target:** < 150ms p95 API latency.
- **Rollback:** Revert `app/api/events/checkout/route.ts` via git.

### REP-002: Lock Down `GET /api/admin/companies` to `SUPER_ADMIN`
- **Problem:** Any authenticated store `ADMIN` or `STAFF` can retrieve 200 other tenants' `Company` records via `GET /api/admin/companies`.
- **Expected Responsibility:** Platform-wide company enumeration must be strictly restricted to `SUPER_ADMIN` (or `GHUBA_ADMIN` if required).
- **Observed Behaviour:** `app/api/admin/companies/route.ts` exports a raw `GET()` with no `withApiHandler` or role check; `middleware.ts` permits all `canAccessDashboard` users.
- **Root Cause:** Route missed `withApiHandler` migration.
- **Required Change:** Wrap `GET` in `withApiHandler(..., { requireAuth: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"] })`.
- **Affected Components:** `app/api/admin/companies/route.ts`.
- **Tenant Impact:** Blocks unauthorized cross-tenant reads by store `ADMIN`/`STAFF`; preserves `SUPER_ADMIN` dashboards.
- **Ghuba Impact:** **NONE** — `middleware.ts` untouched; `GHUBA_ADMIN` explicitly preserved (`ADV-004`).
- **Acceptance Criteria:** Store `ADMIN` calling `GET /api/admin/companies` receives `403`; `SUPER_ADMIN` receives `200`.
- **Verification:** API role negative test (Tenant A Admin -> 403; Super Admin -> 200).
- **Regression:** `/dashboards` and `/super-admin` company lists continue working for `SUPER_ADMIN`.
- **Performance Target:** No latency degradation.
- **Rollback:** Revert `app/api/admin/companies/route.ts`.

### REP-003: Fix Cross-Tenant Parent Dashboard IDOR (`GET /api/admin/dashboard/parent/[slug]`)
- **Problem:** Any authenticated dashboard user can pass any `userId` query param to read another parent's children's names, classrooms, attendance, and grades.
- **Expected Responsibility:** A parent must ONLY access their own linked children in their own school tenant; school admins may only view parents belonging to their own `companyId`.
- **Observed Behaviour:** `app/api/admin/dashboard/parent/[slug]/route.ts` queries `prisma.parent.findUnique({ where: { userId: parentUserId } })` without checking session identity or `companyId`.
- **Root Cause:** Missing session-to-`parentUserId` equality check and missing `companyId` filter.
- **Required Change:** Resolve `company` from `[slug]` via `resolveAuthorizedCompany`, enforce `parent.companyId === company.id`, and require `context.user.id === parentUserId` unless caller is `SCHOOL_ADMIN`/`ADMIN`/`SUPER_ADMIN` for that tenant.
- **Affected Components:** `app/api/admin/dashboard/parent/[slug]/route.ts`.
- **Tenant Impact:** `school@v1` (Parents, Students, School Admins).
- **Ghuba Impact:** **NONE**.
- **Acceptance Criteria:** Parent A requesting Parent B's `userId` receives `403`; Tenant A Admin requesting Tenant B's parent receives `403`/`404`.
- **Verification:** Cross-parent & cross-tenant API tests.
- **Regression:** Parent dashboard loads normally for authenticated parent viewing own children.
- **Performance Target:** < 200ms p95.
- **Rollback:** Revert `app/api/admin/dashboard/parent/[slug]/route.ts`.

### REP-004: Fix Broken Course Curriculum & Event Admin Param Routes + Mass Assignment
- **Problem:** `app/api/admin/courses/[id]/curriculum/route.ts` reads `params.courseId` (always `400`) and omits `companyId`; `app/api/admin/company-events/[eventId]/route.ts` and `company-check-in/[registrationId]/route.ts` read undefined `params.adminSlug` and spread raw `...body` into `prisma.event.update`.
- **Expected Responsibility:** Course admins manage curriculum only for their tenant's courses; event admins manage events and attendee check-in only for their tenant's events using whitelisted update fields.
- **Observed Behaviour:** Routes fail or operate with `adminSlug: undefined` and allow arbitrary field overwrites via `...body`.
- **Root Cause:** Copy-paste from differently parameterized routes and `.passthrough()` Zod schemas.
- **Required Change:** Read `params.id` (course), resolve `companyId` from `context.companyId`/`resolveAuthorizedCompany` (never undefined `adminSlug`), scope all queries by `companyId`, and replace `...body` with an explicit Zod schema of allowed event fields.
- **Affected Components:** `app/api/admin/courses/[id]/curriculum/route.ts`, `app/api/admin/company-events/[eventId]/route.ts`, `app/api/admin/company-check-in/[registrationId]/route.ts`.
- **Tenant Impact:** `courses@v1`, `courses-2@v1`, `courses-3@v1`, `events@v1`.
- **Ghuba Impact:** **NONE**.
- **Acceptance Criteria:** Tenant A admin edits own event/check-in and fetches own course curriculum (`200`); Tenant B IDs return `404`; mass-assignment fields (`companyId`, `id`) are rejected/stripped.
- **Verification:** Unit + integration tests for all 3 routes.
- **Regression:** Course curriculum editor and event check-in scanner work end-to-end.
- **Performance Target:** < 150ms p95.
- **Rollback:** Revert the 3 route files.

### REP-005 (ADVISORY — REQUIRES APPROVAL): Tenant-Scope `TillPaymentService.adminConfirmPayment` & `rejectPayment`
- **Problem:** Tenant A `ADMIN` can confirm or reject Tenant B's M-Pesa Till payment orders.
- **Ghuba Impact:** **SHARED WITH GHUBA (`lib/payments/tillService.ts`) — IMPLEMENTATION PROHIBITED PENDING EXPLICIT APPROVAL.** See [GHUBA-EXCLUSION-AND-ADVISORY-REGISTER.md](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/GHUBA-EXCLUSION-AND-ADVISORY-REGISTER.md) (`ADV-002`).

---

## Batch 2 — P1 Vertical Completeness & Admin Sidebar Parity

### REP-006: Remediate 117 Dead Admin Sidebar Links (`constant/CATEGORY_MENUS.ts`)
- **Problem:** 53 unique `/admin/[slug]/*` sidebar links in `CATEGORY_MENUS.ts` resolve to HTTP 404.
- **Required Change:** Map broken links to their canonical existing `/admin/[slug]/*` routes (e.g., `/store-transport-routes`, `/store-library`, `/store-hostel`, `/store-staff`, `/store-reports`) and implement or hide unbuilt `saas-*` routes until their backend modules exist.
- **Ghuba Impact:** **NONE** (non-Ghuba tenant admin sidebar).
- **Acceptance Criteria:** Zero 404 links across all 80 vertical menu categories verified by `audit_admin_menus.ts`.

### REP-007: Replace Hardcoded Media Demo Videos & Integrate Short-Form Reels in `MediaLayout`
- **Problem:** `LatestVideosSection` renders 4 hardcoded demo videos pointing to dead `/media/video/*` links without `buildUrl()`; short-form content is disconnected at `/site/[slug]/feed`.
- **Required Change:** Remove dead hardcoded fallback URLs, render an appropriate empty state when DB has 0 videos, wire `buildUrl()` to real DB video detail/playback routes, and add a dedicated Short-Form Reels entry/section wired to `/site/[slug]/feed`.
- **Ghuba Impact:** **NONE** (isolated to `MediaLayout`).

### REP-008: Fix `resolveVerticalTaxonomy()` Fallthroughs & Automotive `generateMetadata()` Ghuba Leak
- **Problem:** `company-portfolio@v1`, `company-portfolio-light@v1`, and `default-site@v1` fall through to `"uncategorized"`; `automotive/listings/[id]/page.tsx` line 42 passes `siteType: "GHUBA"`.
- **Required Change:** Add explicit mappings in `lib/vertical-dashboard-resolver.ts` and change `siteType: "GHUBA"` to `siteType: "TENANT_STORE"` in `app/site/[slug]/automotive/listings/[id]/page.tsx`.
- **Ghuba Impact:** **NONE**.

---

## Batch 3 — P2/P3 Seed Coverage, Placeholders & Core Web Vitals Optimization

### REP-009: Clean Remaining Hardcoded Placeholder Strings in 20 Layouts & Seed Missing Vertical Demo Stores (`saas@v1`, `media-entertainment`, `nonprofit-community`, `school-portal-demo`)
- **Ghuba Impact:** **NONE** (non-Ghuba staging seed only).

### REP-010: Reduce CLS (`<= 0.1`) & Code-Split `/site/[slug]` Layout Imports
- **Problem:** `ecommerce-agrovet@v1` measured `CLS = 0.477` and `/site/[slug]` compiled 7,568 modules on cold load.
- **Required Change:** Add explicit `aspect-ratio` / `min-h` reservations on hero sliders and lazy-load layout shells via `next/dynamic` per resolved `shellLayout`.
- **Performance Target:** `LCP <= 2.5s`, `CLS <= 0.1`, `TTFB <= 800ms` in production build (`next start`).
- **Ghuba Impact:** Verify `app/site/[slug]/page.tsx` keeps `GhubaLayout` path untouched before any dynamic import refactor.
