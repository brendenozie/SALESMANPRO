# SalesmanPro Service Management Recommended Implementation Roadmap

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Rule:** Categorized P0–P3 with evidence, impact, affected components, dependencies, risks, and acceptance criteria.

---

## P0 — Critical Architectural, Security & Runtime Integrity Fixes

### P0-1: Fix Runtime Crashes in Public Self-Service & Job Card APIs
- **Problem:** `PATCH /api/services/bookings/public` crashes on non-existent `tx.serviceBookingAudit.create` (`lines 311, 414`), uses invalid enums `RESCHEDULED` (`line 298`) and `APPROVED` (`line 341`), and passes `actorName` instead of `actorId` (`lines 234, 363`). `app/api/services/jobcards/route.ts:249` updates non-existent `ServiceBooking.totalPrice` instead of `totalAmount`.
- **Business Impact:** Customers cannot reschedule, approve diagnostic quotes, or settle balances via self-service.
- **Proposed Solution:** Write audit entries to `ServiceBooking.auditHistory` JSON via `transitionServiceBookingStatus`; use `RESCHEDULE_REQUESTED` and valid `ServiceJobStage` values; fix `totalAmount` in `jobcards/route.ts`.
- **Affected Components:** `app/api/services/bookings/public/route.ts`, `app/api/services/jobcards/route.ts`, `components/site/ServiceBookingTracker.tsx`.
- **Dependencies:** None. **Risk:** Low.
- **Acceptance Criteria:** Public reschedule, quote approval, and M-Pesa balance settlement succeed end-to-end without Prisma errors.

### P0-2: Remediate Cross-Tenant IDOR & Privilege Escalation Vulnerabilities
- **Problem:** `app/api/admin/staff/[id]/route.ts` lacks `{ requireAuth: true, requireTenant: true }` and `companyId` scoping; `actions/staff.ts` (`addStaffMember`) lacks auth and allows creating `ADMIN` users for any `companyId`; `admin/staff/route.ts`, `admin/appointments/route.ts`, `calendar-services/route.ts`, and `quotations/[id]/route.ts` lack strict `context.companyId` enforcement.
- **Business Impact:** Critical cross-tenant data exposure and unauthorized admin account creation.
- **Proposed Solution:** Enforce `requireAuth: true, requireTenant: true` and `where: { id, companyId: context.companyId }` on all admin routes and Server Actions.
- **Affected Components:** `app/api/admin/staff/**`, `actions/staff.ts`, `app/api/admin/appointments/**`, `app/api/admin/calendar-services/route.ts`, `app/api/admin/quotations/[id]/route.ts`.
- **Dependencies:** None. **Risk:** Low (may surface callers passing wrong `companyId`).
- **Acceptance Criteria:** Cross-tenant requests return 401/403/404; verified by integration tests.

### P0-3: Fix Ghuba Service Booking Breakage & Make Order/Booking Creation Atomic
- **Problem:** `app/ghuba/productlist/[id]/ProductPageClient.tsx` (lines 24–75, 115–135) routes "Book Service" to Real Estate `POST /api/admin/showings` instead of `ServiceBooking`/`CustomerOrder`; `lib/marketplace/publicationService.ts:67-77` marks service listings with `authoritativeQty === 0` as `SOLD`; `app/api/shop/serviceOrders/route.ts:277-279` swallows `SlotConflictError` after payment; `lib/payments/syncPayment.ts` does not sync `ServiceBooking.depositPaid`/`paymentStatus`.
- **Business Impact:** Ghuba service listings cannot generate operational bookings, orders, job cards, or commissions; storefront customers can be charged for unavailable slots.
- **Proposed Solution:** Fix `publicationService.ts` for non-physical services; route Ghuba service booking through `availabilityEngine.ts` + `serviceOrders/route.ts`; lock slots before payment capture; sync `syncAuthoritativePayment` with `ServiceBooking`.
- **Affected Components:** `app/ghuba/productlist/[id]/ProductPageClient.tsx`, `lib/marketplace/publicationService.ts`, `app/api/shop/serviceOrders/route.ts`, `lib/payments/syncPayment.ts`.
- **Dependencies:** P0-1. **Risk:** Medium.
- **Acceptance Criteria:** Ghuba service bookings create linked `CustomerOrder` + `ServiceBooking` + `ServiceJobCard` atomically; slot conflicts abort before payment capture.

### P0-4: Fix Availability Engine Timezone Skew, Unassigned-Booking Bug & Missing Indexes
- **Problem:** `lib/services/availabilityEngine.ts` uses UTC (`parseDateBoundsUTC`) for same-day notice checks and treats `assignedStaffId: null` as blocking **all** staff (`lines 316-321`). `ServiceBooking` lacks `@@index([status, bookingDate])` for reminder cron and `ServiceJobCard` lacks `@@index([jobNumber])`.
- **Business Impact:** 3-hour slot skew in East Africa (UTC+3), false "fully booked" states, and slow reminder queries.
- **Proposed Solution:** Convert `now` to `Company.timezone` (default `Africa/Nairobi`); count unassigned bookings against `activeBookableStaff.length` capacity; add missing Prisma indexes.
- **Affected Components:** `lib/services/availabilityEngine.ts`, `prisma/schema.prisma`, `lib/services/bookingReminderNotifier.ts`.
- **Dependencies:** None. **Risk:** Low.
- **Acceptance Criteria:** Availability matches merchant local time; 1 unassigned booking with 3 staff leaves 2 slots open.

---

## P1 — Essential Usability, Navigation & Operational Fixes

### P1-1: Consolidate Dashboards & Fix Broken Navigation
- **Problem:** `AdminLayout.tsx:218-222` shadows tailored menus; `/quotations` is missing from sidebar; `ServiceProviderDashboard.tsx` has 404 links (`/feedback`, `/timesheet`) and synthetic metrics; `BarbershopDashboardClient.tsx` has hardcoded mock chair data and links walk-ins to `/clients`; `DrycleaningDashboardClient.tsx` links intake to retail `/orders`.
- **Business Impact:** Merchants cannot find Quotations, hit 404s, or get routed into retail e-commerce screens.
- **Proposed Solution:** Unify into one contextual Service Operations Workspace in `AdminLayout.tsx` + `CATEGORY_MENUS.ts`; add `/quotations` to sidebar; unify customer directory on `/consumers`; remove mock data and 404 links.
- **Affected Components:** `components/AdminLayout.tsx`, `constant/CATEGORY_MENUS.ts`, `components/admin/ServiceProviderDashboard.tsx`, `BarbershopDashboardClient.tsx`, `DrycleaningDashboardClient.tsx`.
- **Dependencies:** None. **Risk:** Low.
- **Acceptance Criteria:** Zero 404 links, zero mock chair cards, Quotations accessible from sidebar, Drycleaning intake routes to `/job-cards`.

### P1-2: Build Real Interactive Calendar & Direct Booking Creation
- **Problem:** `/admin/[slug]/calendar` duplicates `/appointments` as a list, ignores `calculateServiceAvailability`, and lacks `+ New Appointment` or inline staff assignment.
- **Business Impact:** Receptionists cannot visually manage staff schedules, breaks, or phone bookings.
- **Proposed Solution:** Replace `/calendar` with Day / Week / Staff-Column grid reading `calculateServiceAvailability` + `ServiceBooking`; add `+ New Appointment / Walk-In` modal and inline staff reassignment on `/appointments`.
- **Affected Components:** `app/admin/[slug]/calendar/**`, `app/admin/[slug]/appointments/**`, `AdminAppointementsClient.tsx`.
- **Dependencies:** P0-4. **Risk:** Medium.
- **Acceptance Criteria:** Staff shifts, breaks, leave, and bookings render on Day/Week/Staff grid; receptionists can create and reassign bookings without leaving the page.

### P1-3: Link `Quotation` to `ServiceBooking` & `ServiceJobCard`
- **Problem:** `Quotation` has no FK to `ServiceBooking` or `ServiceJobCard`, forcing disconnected quoting workflows.
- **Proposed Solution:** Add optional `bookingId` and `jobCardId` on `Quotation`; allow creating/viewing quotes directly from a booking or job card.
- **Affected Components:** `prisma/schema.prisma`, `app/admin/[slug]/quotations/**`, `app/admin/[slug]/job-cards/**`.
- **Dependencies:** P1-1. **Risk:** Low.
- **Acceptance Criteria:** Quotes generated from a job card or booking link back to the job and auto-sync approval status.

---

## P2 — Important Multi-Vertical & Architectural Improvements

### P2-1: Multi-Service Visits, Service Add-Ons & Physical Resource Scheduling
- **Problem:** Single-service checkout; no `ServiceAddon` or `ServiceResource` (chairs, bays, rooms).
- **Proposed Solution:** Add `ServiceAddon`, `ServiceBookingItem`, and `ServiceResource` models; update `availabilityEngine.ts` and `CheckoutClient.tsx` to support multi-service duration summing and resource conflict checks.
- **Dependencies:** P0-4, P1-2. **Risk:** Medium.

### P2-2: Vertical Profiles, Typed Intake Checklists & `JobCardLineItem`
- **Problem:** All 17 `ServiceJobStage` values exposed uniformly; `servicePayload Json?` is untyped; no itemized parts/labor or inventory deduction.
- **Proposed Solution:** Introduce Vertical Profiles (filtering stages/labels per vertical), typed intake templates (Auto, Drycleaning, Electronics, Field), and `JobCardLineItem` linked to `Product` inventory.
- **Dependencies:** P1-1. **Risk:** Medium.

### P2-3: Converge Legacy Booking & Customer Models
- **Problem:** `Appointment`, `FinanceAppointment`, `Booking` compete with `ServiceBooking`; `Client` competes with `Consumer`; `WhatsAppConversation` lacks customer FK.
- **Proposed Solution:** Consolidate onto `ServiceBooking` and `Consumer` with backward-compatible API adapters.
- **Dependencies:** P0-2, P1-1. **Risk:** High (requires careful data migration).

---

## P3 — Advanced Capabilities

### P3-1: Walk-In Queue Engine & Public Wait-Time Display
- Add `QueueTicket` model, ticket numbering (`A-01`), wait-time estimation, and live lobby/barbershop queue screen.

### P3-2: Field Service Dispatch & Mobile Technician View
- Add geolocation (`lat`/`lng`), service zones, travel-time buffers, `EN_ROUTE` / `ARRIVED` dispatch states, and crew assignment.

### P3-3: Recurring Bookings & Service Contracts
- Add `RecurrenceRule` (`RRULE` / interval), automated occurrence generation, skip/reschedule exceptions, and contract billing.

