# SALESMANPRO — ADMIN ROLE, PERMISSION & TENANT ISOLATION MATRIX

**Last Updated:** 2026-11-26  
**Sources Verified:** `middleware.ts`, `lib/auth/authorization.ts`, `lib/auth/destinationResolver.ts`, `lib/hooks/withApiHandler.ts`, `lib/auth/tenantScope.ts`, `lib/route-access/enforcement.ts`, `lib/school/schoolAuthContext.ts`.

---

## 1. Authoritative Platform & Store Roles (From Codebase)

| Role | Default Landing Destination | Scope | Permitted Operations | Verified Enforcement Gaps |
|---|---|---|---|---|
| `SUPER_ADMIN` | `/dashboards` | Platform-wide | Platform governance, route access control (`/super-admin/system/route-access`), Till final verification (`/api/payments/till/super-verify`), cross-store support | Properly gated in `middleware.ts` & `withApiHandler` |
| `GHUBA_ADMIN` | `/super-admin` | Ghuba Marketplace (EXCLUDED) | Ghuba platform operations | Strictly excluded from modifications |
| `ADMIN` (Store Owner/Admin) | `/admin/[slug]` | Single Tenant (`companyId`) | Full management of own store: catalog, orders, bookings, events, courses, staff, settings, reports | **P0 GAP:** Can call `GET /api/admin/companies` to enumerate 200 other tenants; can call `POST /api/payments/till/admin-confirm` & `reject` on another tenant's `orderId`; can call `GET /api/admin/dashboard/parent/[slug]?userId=...` for any parent ID |
| `STAFF` | `/admin/[slug]` | Single Tenant (`companyId`) | Assigned operational modules (orders, bookings, listings) | **P0 GAP:** `middleware.ts` allows any `canAccessDashboard` user through `/api/admin/*`; unscoped endpoints lack granular staff permission checks |
| `CASHIER` | `/admin/[slug]/storepos` | Single Tenant POS | POS sales, checkout, shift sessions | Properly routed by `resolveDestinationFromToken` |
| `DRIVER` / `SCHOOL_DRIVER` | `/admin/[slug]/store-transport-routes` | Assigned Routes | Assigned delivery/school transport routes | Isolated destination routing verified |
| `DOCTOR` | `/doctor` | Assigned Clinic / Patients | Assigned appointments, visit notes, diagnoses, prescriptions | Healthcare booking API properly tenant-scoped |
| `EDUCATOR` / `TUTOR` / `LECTURER` | `/admin/[slug]` | Assigned Courses / Classes | Course curriculum, lesson plans, assignments, grading | **P0 GAP:** `GET /api/admin/courses/[id]/curriculum` broken (`params.courseId` bug) and lacks `companyId` scoping |
| `PARENT` | `/school` / Parent Portal | Own Linked Children Only | View own children's attendance, grades, timetables, fees | **P0 GAP:** `GET /api/admin/dashboard/parent/[slug]?userId=...` allows IDOR lookup of arbitrary `userId` without matching session user or tenant |
| `STUDENT` | `/school` / Student Portal | Own Academic Record | View own classes, assignments, grades, enrolled courses | LMS enrollment properly enforces `course.companyId` and `user.id` |
| `CLIENT` / `CONSUMER` / `USER` | `/clients` or Storefront `/profile` | Self (Storefront Customer) | Browse, purchase, book, enrol, view own orders/tickets/downloads/profile | Blocked from `/admin/[slug]` (verified by Playwright redirect to `/signin`); **P0 GAP:** Unauthenticated callers can abuse `POST /api/events/checkout` with `paymentMethod: "cash"` to mark paid tickets `PAID` |
| `RIDER` | `/ghuba/rider/dashboard` | Ghuba (EXCLUDED) | Ghuba last-mile delivery | EXCLUDED — PROTECTED |

---

## 2. Enforcement Layers Audited

1. **Navigation (`constant/CATEGORY_MENUS.ts`):** Visibility-only; 117 dead links found across 53 unique paths.
2. **Edge Middleware (`middleware.ts`):** Redirects unauthenticated users on `/admin/*`, `/dashboards/*`, `/super-admin/*` to `/signin`. Enforces `SUPER_ADMIN` on `/super-admin/system/route-access`. **Weakness:** For `/api/admin/*`, middleware only checks `canAccessDashboard(apiToken)`, relying on each route handler to enforce tenant `companyId` and granular roles.
3. **API Wrapper (`withApiHandler`):** Enforces `verifyAuth`, rate limiting, `allowedRoles`, and `resolveAuthorizedCompany` when configured. However, **unwrapped routes** (e.g., `app/api/admin/companies/route.ts`) and **routes with `requireAuth: false`** (e.g., `app/api/events/checkout/route.ts`) bypass these safeguards.
4. **Database Scoping (Prisma):** Storefront detail pages (66/66 audited) enforce `companyId: company.id`. Several admin & payment endpoints (`tillService.ts`, `admin/companies`, `admin/dashboard/parent/[slug]`, `admin/courses/[id]/curriculum`, `admin/company-events/[eventId]`, `admin/company-check-in/[registrationId]`) lack verified tenant ownership checks.
