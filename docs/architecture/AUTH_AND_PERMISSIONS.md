# Authentication and Permissions

Authoritative files: roles in the `ROLES` enum of `prisma/schema.prisma`; permissions in `lib/rbac/permissions.ts`; default permissions per role in `lib/rbac/roleTemplates.ts`; route requirements in `lib/rbac/routePolicies.ts`. Do not copy their contents elsewhere.

## Sign-in

NextAuth configuration: `lib/auth.ts`. Adapter: `lib/prisma-adapter.ts`.

| Provider | Used for |
| --- | --- |
| Email and password | Everyone |
| Google | When configured. Links to an existing account with the same email |
| School code | Students, 6-digit code |
| Token sign-in | Handover from the auth host to a storefront or custom domain |

Other entry points: `app/api/auth/app-login/`, `app/api/auth/mobile-login/`, `app/api/auth/accept-invite/`, `app/api/agent/auth/login-code/`, and the POS PIN in `lib/pos/posSessionService.ts`.

**Sessions** are JWTs valid 30 days, refreshed daily. Browsers use a cookie; desktop and mobile send the same encrypted token as `Authorization: Bearer`. There is no server-side session record, so access is revoked by the database status checks in `lib/rbac/authorize.ts` (cached about 30 seconds), not by invalidating the token.

## User types

| Group | Roles (examples) | Home |
| --- | --- | --- |
| Platform | SUPER_ADMIN, GHUBA_ADMIN | `app/super-admin/` |
| Business owner and admin | ADMIN, or the company owner | `app/admin/[slug]/` |
| Staff | STAFF, STAFF_MEMBER, SERVICE_PROVIDER, editorial and social roles | Admin or agents, limited by permissions |
| Sales agent | AGENT | `app/agents/[slug]/` |
| School | HEADTEACHER, EDUCATOR, STUDENT, PARENT | `app/school/[slug]/` |
| Healthcare | DOCTOR, PATIENT | `app/doctor/[slug]/`, `app/patient/[slug]/` |
| Delivery | RIDER, STORE_DRIVER, SCHOOL_DRIVER | Ghuba rider pages |
| Customer | USER, CONSUMER, CLIENT | Storefront account, `app/clients/[slug]/` |

Dashboard role checks also accept strings that are not in the enum (such as MANAGER, CASHIER, PRINCIPAL), which come from staff and POS roles.

## Authorization layers

A request passes each in order.

1. **Middleware** (`middleware.ts`). `/api/admin` needs a dashboard-capable role; `/api/super-admin` needs SUPER_ADMIN or GHUBA_ADMIN (route-access management: SUPER_ADMIN only). A short allowlist of admin paths is public, such as contact and enquiry submission.
2. **Wrapper** (`lib/hooks/withApiHandler.ts`). Session, rate limit, `allowedRoles`, then tenant. A `companyId` in the query, header or body must agree and be one the user may access, otherwise 403.
3. **RBAC** (`lib/rbac/authorize.ts`). Builds the effective permissions: owner and SUPER_ADMIN get everything; others get the role template, plus grants, minus revocations. Enforced where the route sets `requiredPermissions`.
4. **Store scope**. COMPANY, ASSIGNED_STORES, ASSIGNED_BRANCHES, ASSIGNED_LOCATIONS or OWN_RECORDS. Enforced only with `requireStoreScope`, or when the handler applies the scope itself.
5. **Route access** (`lib/route-access/`). A policy engine that can disable, pilot or restrict routes and features globally or per tenant. Its defaults come from `data/route-access/route-inventory.json`. On admin pages, staff pass when their role holds the page's permission in `lib/rbac/routePolicies.ts`; a page missing from that table is closed to them. Admin APIs are closed to staff unless `STAFF_API_POLICIES` in the same file lists the route pattern (ADR-019, ADR-020). Open so far: articles, writers, enquiries, orders, catalogue, stock and purchasing, quotations, packages, staff, roles, payroll, commissions, finance and payments, clinics, deliveries and transport, customers, leads, email, WhatsApp and marketing, media, store locations and profile, events and travel, projects and nonprofit, store listings and sales figures, fitness, library, hostels, property and school. Others stay closed. See [ROUTE_ACCESS_ARCHITECTURE](ROUTE_ACCESS_ARCHITECTURE.md).

**Admin pages** apply the same sequence in `app/admin/[slug]/layout.tsx`. A page check does not protect the API behind it.

**Multiple roles and tenants**: `lib/rbac/experienceResolver.ts` picks the landing area; `lib/rbac/contextSwitcher.ts` with `app/api/auth/switch-context/` changes the active one.

## Which guard to use

| Situation | Use |
| --- | --- |
| New API route | `withApiHandler` with `requiredPermissions`, and `companyRecords` for the ids it accepts |
| Open an admin API to staff | The row above, then list it in `STAFF_API_POLICIES` and run `npm run test:staff-api` |
| Save a request body as it comes | `writableFields` in `lib/auth/tenantRecords.ts` |
| Route that finds the company by `[slug]` | `companyFromSlug: true` on `withApiHandler`: it authorizes that company and uses the caller's permissions there |
| Changing a product, service or property listing | `mayManageListing` in `lib/marketplace/listingAccess.ts` |
| Approving or changing a subscription | `mayDecideSubscription` in `lib/subscriptions/approval.ts` (ADR-024) |
| Route outside `withApiHandler` that acts for a store | `requireStaffOf` (with permissions) or `resolveStaffCompany` in `lib/rbac/requireStaffOf.ts`. `resolveAuthorizedCompany` also accepts customers (ADR-026) |
| Showing an order to someone | `getOrderViewer` and `maySeeOrder` in `lib/orders/orderViewer.ts` |
| Downloading or uploading a record through sync | `lib/sync/entityAccess.ts` (ADR-027) |
| Contacting a printer or terminal | `isDeviceAddress` in `lib/devices/access.ts` |
| Admitting a ticket holder, or undoing it (managers only) | `setCheckIn` in `lib/events/checkIn.ts` |
| Showing a ticket order to its buyer | Signed token checked in `app/api/events/orders/route.ts` |
| Deliveries shown to a rider | `visibleDeliveries` in `lib/logistics/staffAccess.ts`, for the OWN_RECORDS scope. `withoutPin` removes the handover PIN |
| A shipment shown to its customer | `customerAccess` in `lib/logistics/shipments.ts`: signed link or account. The booking's phone number shows details but not the PIN, because the driver knows it |
| A patient's file or clinical record | `findClinicPatient` in `lib/healthcare/patients.ts`. Do not compare `user.companyId`: a patient may be registered elsewhere (ADR-033) |
| A patient or doctor portal request | `authenticatePatientRequest` (own records only) or `authenticateDoctorRequest` in `lib/healthcare/auth.ts` |
| Clinical work short of full access | `healthcare.triage` (vitals), `healthcare.lab`, `healthcare.pharmacy` (ADR-032) |
| One staff member changing another's role, access, pay, email or PIN | `lib/rbac/delegation.ts` (ADR-023) |
| Who may open a video, gallery, episode or library item | `checkMediaAccess` in `lib/media/access.ts`. `cms.view` previews drafts of the person's own store |
| Travel bookings and departures | `lib/travel/access.ts`. `services.manage` runs them, `services.view` reads, `finance.transactions` reads and records payments. Own-record staff get what they are assigned or lead |
| A pupil named in a request | `authorizeStudent` in `lib/school/portalAccess.ts`: the pupil, their own parent, or staff who reach them |
| A teacher's own API | `withTeacherApi` in `lib/school/teacherApi.ts`. Staff admin routes narrow with `teacherScope` and `scopedStudentWhere` (ADR-043) |
| Online courses | `lib/lms/access.ts`. `school.view` and `school.manage` in the course's own company; `finance.*` for payouts. Instructors reach the courses they teach, or that nobody teaches, and cannot publish, price or delete (`lib/lms/teaching.ts`, academies only) |
| Gym memberships, classes, sessions and members | `lib/fitness/access.ts`. `services.manage` runs everything, `fitness.desk` is reception, `fitness.coach` is a trainer, `finance.transactions` reads and records payments. Trainers and own-record staff get what they lead. Role templates: `gym_manager`, `gym_front_desk`, `gym_trainer` |
| Vehicles, test drives and deals | `products.edit` or `products.publish` changes a vehicle, `customers.edit` works enquiries and test drives, `orders.process` works deals, `orders.process` or `finance.transactions` records payments. Costs need `products.edit` or a finance permission. Own-record staff get what they are assigned |
| Rents, leases, deposits, landlords and property reports | `property.manage` or `finance.view` reads, `property.manage` or `finance.transactions` records money. `property.view` opens properties, leads and assigned repairs only (ADR-041) |
| A repair request | `visibleTickets` and `changeTicket` in `lib/properties/maintenance.ts` |
| A customer's own travel booking | `ownBookings` and `bookingIdFrom` in `lib/travel/customerAccess.ts`. An email counts only when it is verified |
| Tasks on the shared board | `lib/tasks/taskBoard.ts`: `staff.view` or `staff.edit` manages all, others see and move their own |
| A form that can change someone's sign-in email | `mayEditLogin` in the same file |
| Public endpoint | `withApiHandler` with `requireAuth: false` and rate limiting; validate everything |
| Server component | `getAuthSession`, then `resolveAuthorizedCompany` |
| Admin page that loads data on the server | `requireAdminPage(company, "page-path")` in `lib/rbac/adminPageGuard.ts`, before the first query. It applies the admin layout's own rule (`enforceAdminAccess`), including the one for people of a school. `npm run check:admin-pages` fails when a page forgets it |
| Admin page or route for the platform's own team | `requirePlatformStaff` (pages) or `platformRoleOf` in `lib/auth/platformStaff.ts`. Every store owner has the role `ADMIN`, so do not test for it |
| An order named by a store | `storeHasOrder` in `lib/orders/storeHasOrder.ts` |
| School route | `resolveSchoolActorContext` in `lib/school/schoolAuthContext.ts` |
| AI route | `resolveAIAuth` in `lib/ai/authHelper.ts` |
| Agent workspace | `lib/auth/agentGuard.ts` |
| Webhook | Provider signature, failing closed |
| Cron route | Secret from the environment, failing closed |

## Coverage

- Hiding a menu item from staff does not block its API. Declare `requiredPermissions` on the route itself.
- Verified: `npm run test:staff-rbac` passed (32 checks) on 2026-12-22. It tests the permission resolver, not every route.
- When loading by `[id]`, also match `companyId`. For ids in the path, query or body, declare `companyRecords` on `withApiHandler`: an id outside the authorized company gets 404 before the handler runs. Models with no `companyId` need a path in `lib/auth/tenantRecords.ts`.
- `npm run test:staff-api` calls every open route as staff without the permission and as staff of another company. It needs a disposable local MongoDB.
