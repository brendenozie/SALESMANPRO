# SALESMANPRO — TENANT ISOLATION & ROLE SECURITY AUDIT

**Date:** 2026-11-26  
**Release Gate Status:** **BLOCKED — 5 CONFIRMED P0 CRITICAL SECURITY & PAYMENT INTEGRITY FAILURES**  
**Automated Route-Access Suite (`npm run test:route-access`):** 21/21 PASSED  
**Automated Theme Integrity Suite (`npm run test:theme-ecosystem`):** 40/40 PASSED  
**Direct Code & Runtime Security Audit:** Uncovered **5 confirmed P0 blockers** that existing unit tests did not cover.

---

## 1. Confirmed P0 Release Blockers (Must Fix Before Certification)

### P0-SEC-001: Unauthenticated Paid Event Ticket Bypass & Cross-Event Ticket Injection
- **Location:** [app/api/events/checkout/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/events/checkout/route.ts#L64-L69) and [L258-L269](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/events/checkout/route.ts#L258-L269)
- **Severity:** **P0 — CRITICAL (Payment Integrity + Cross-Tenant Injection)**
- **Evidence:**
  1. `POST /api/events/checkout` is exported with `{ requireAuth: false }`.
  2. Lines 258–269 accept `paymentMethod: "cash" | "card" | "pos" | "in_person"` and immediately execute `prisma.eventTicketPurchase.updateMany({ data: { paymentStatus: "PAID" } })` and return scannable QR tickets — **without checking that the caller is an authenticated POS staff member of that store**.
  3. Line 66 fetches `prisma.eventTicket.findMany({ where: { id: { in: ticketIds } } })` without filtering by `eventId` or `companyId`, allowing cross-event / cross-tenant ticket IDs.
- **Affected Themes:** `events@v1` (and any theme invoking event checkout).
- **Ghuba Impact:** Isolated fix inside `app/api/events/checkout/route.ts` does NOT touch `lib/payments/paystack.ts` or Ghuba.

### P0-SEC-002: Cross-Tenant Enumeration of All Platform Companies via `/api/admin/companies`
- **Location:** [app/api/admin/companies/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/companies/route.ts#L8-L37)
- **Severity:** **P0 — CRITICAL (Cross-Tenant Data Exposure)**
- **Evidence:** Route is NOT wrapped in `withApiHandler` and has NO `SUPER_ADMIN` role check. Because `middleware.ts` (lines 177–191) permits ANY user where `canAccessDashboard(apiToken) === true` (i.e., any store `ADMIN` or `STAFF`), Tenant A's admin or staff can call `GET /api/admin/companies` and retrieve up to 200 other tenants' company records, user counts, and subscription statuses.
- **Affected Themes:** Platform-wide (all 56 non-Ghuba themes).
- **Ghuba Impact:** Can be fixed in isolation in `app/api/admin/companies/route.ts` without touching `middleware.ts` or Ghuba (`ADV-004`).

### P0-SEC-003: Cross-Tenant Parent & Child Academic Record IDOR
- **Location:** [app/api/admin/dashboard/parent/[slug]/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/dashboard/parent/[slug]/route.ts#L6-L65)
- **Severity:** **P0 — CRITICAL (Cross-Tenant & Minor Privacy Exposure)**
- **Evidence:** Handler accepts `parentUserId = searchParams.get("userId")` and queries `prisma.parent.findUnique({ where: { userId: parentUserId } })` with children's names, classrooms, live class schedules, attendance, and grades — **without verifying `context.user.id === parentUserId` AND without verifying `parent.companyId` matches `[slug]` or `context.companyId`**.
- **Affected Themes:** `school@v1` (Schools & Education Management).
- **Ghuba Impact:** None (school-only route).

### P0-SEC-004: Cross-Tenant Till Payment Confirmation / Rejection (SHARED INFRASTRUCTURE — ADVISORY ONLY)
- **Location:** [lib/payments/tillService.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/payments/tillService.ts#L193-L256), [app/api/payments/till/admin-confirm/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/payments/till/admin-confirm/route.ts#L45-L51), [app/api/payments/till/reject/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/payments/till/reject/route.ts#L44-L49)
- **Severity:** **P0 — CRITICAL (Cross-Tenant Financial Mutation)**
- **Evidence:** `adminConfirmPayment()` and `rejectPayment()` look up `prisma.customerOrder.findUnique({ where: { id: orderId } })` and mutate `orderAudits` without verifying `order.companyId === session.user.companyId` for non-`SUPER_ADMIN` callers.
- **Affected Themes:** All ecommerce, booking, event, and course themes using M-Pesa Till manual verification.
- **Ghuba Impact:** **SHARED WITH GHUBA** — logged in `GHUBA-EXCLUSION-AND-ADVISORY-REGISTER.md` (`ADV-002`) as **ADVISORY ONLY — NOT IMPLEMENTED** pending approval.

### P0-SEC-005: Broken & Unscoped Course Curriculum Endpoint + Broken Event Admin Param Routes
- **Location:** [app/api/admin/courses/[id]/curriculum/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/courses/[id]/curriculum/route.ts#L8-L73), [app/api/admin/company-events/[eventId]/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/company-events/[eventId]/route.ts#L14-L65), [app/api/admin/company-check-in/[registrationId]/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/company-check-in/[registrationId]/route.ts#L13-L47)
- **Severity:** **P0 — CRITICAL (Unscoped Curriculum + Mass Assignment + Broken Admin Params)**
- **Evidence:**
  1. `admin/courses/[id]/curriculum` reads `params.courseId` instead of `params.id` (400 error) and queries `prisma.course.findUnique({ where: { id: courseId } })` with zero `companyId` scope, returning `videoUrl` & `materials.fileUrl` under a global cache key.
  2. `admin/company-events/[eventId]` and `admin/company-check-in/[registrationId]` destructure non-existent `params.adminSlug` (`undefined`) and `company-events/[eventId]` spreads untrusted `...body` directly into `prisma.event.update()`.
- **Affected Themes:** `courses@v1`, `courses-2@v1`, `courses-3@v1`, `events@v1`.
- **Ghuba Impact:** None.

---

## 2. Verified Passing Security Controls

- **Storefront Detail-Page Isolation (`66/66`):** Every non-Ghuba `[id]/page.tsx` enforces `where: { id: realId, companyId: company.id }` and zeroes out `buyingPrice`/`costPrice`.
- **Unauthenticated Admin Route Redirect:** Live Playwright verification confirmed direct navigation to `/admin/{slug}` without a session redirects to `/signin`.
- **Route Access Control Engine (`test:route-access`):** 21/21 tests pass, including disabled route blocking, intra-store user/role whitelists, tenant ID spoofing rejection, and handover token format validation.
- **Digital Entitlements (`test:theme-ecosystem` E3–E4):** Blocks issuance when `paymentVerified: false`, blocks unauthenticated downloads (`401`), and enforces private S3 uploads + RBAC.
- **School Welfare Records (`app/api/school/welfare/route.ts`):** Properly enforces `resolveSchoolActorContext` + `ctx.role === "SCHOOL_ADMIN"` + `companyId: ctx.companyId`.
- **Media Library CRUD (`app/api/media/assets/route.ts`):** Properly enforces `verifyAuth` + `resolveAuthorizedCompany`.
