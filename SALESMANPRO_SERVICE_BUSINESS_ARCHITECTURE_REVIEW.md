# SalesmanPro Service Business Architecture Review

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Scope:** End-to-end technical, product, and data architecture of SalesmanPro's service business management subsystem.

---

## 1. Executive Assessment

SalesmanPro has built a capable core booking and job-card engine (`ServiceBooking`, `ServiceJobCard`, `StaffSchedule`, `lib/services/availabilityEngine.ts`, and `lib/services/serviceLifecycle.ts`) with genuine strengths in concurrency control (Redis distributed locks + in-process mutex + Prisma transactions), idempotency, WhatsApp AI tool-calling, and multi-tenant storefront routing (`middleware.ts` -> `/site/[slug]/...`).

However, the **overall product architecture is fragmented across four competing booking models, three customer identity models, retail e-commerce abstractions (`marketplaceListings`, `CustomerOrder`), and skin-deep vertical dashboards**. Instead of presenting a unified, business-oriented operating environment, the platform exposes internal technical seams to merchants and suffers from critical runtime/security defects in newly added endpoints.

### Core Structural Mistakes Identified
1. **Too Many Disconnected Concepts Exposed to Merchants:** Bookings (`/appointments`), Calendar (`/calendar` duplicating `/appointments`), Work Orders (`/job-cards`), Retail Orders (`/orders`, `/customerorders`), Quotations (`/quotations` — omitted from sidebar), and Walk-Ins (`/service-pos`) operate as separate islands rather than one coherent lifecycle.
2. **Retail E-Commerce Overfitting:** Service catalogues are stored in `marketplaceListings` (a 108-column e-commerce product table with `isbn`, `size`, `color`, `buyingPrice`) rather than a clean service definition with relational add-ons, variations, and resource requirements. Storefront service checkouts (`app/site/[slug]/service-provider/checkout/CheckoutClient.tsx`) inherit e-commerce cart/shipping patterns.
3. **Four Competing Booking Models & Three Customer Models:** `ServiceBooking`, `Appointment` (clinic), `FinanceAppointment` (advisory), and `Booking` (education/tours) coexist with incompatible status enums. `Consumer`, `Client`, and `User` fragment customer history.
4. **Dashboard Fragmentation & Broken Routing:** `ServiceProviderDashboard.tsx`, `BarbershopDashboardClient.tsx`, and `DrycleaningDashboardClient.tsx` are visual skins with hardcoded mock data (`BarbershopDashboardClient.tsx:254-269`), 404 links (`/feedback`, `/timesheet`), and misrouted quick actions (Drycleaning linking to retail `/orders` instead of `/job-cards`; Barbershop linking walk-ins to real-estate `/clients`).
5. **Critical Runtime & Security Defects:** `app/api/services/bookings/public/route.ts` references a non-existent `tx.serviceBookingAudit` model and invalid enums (`RESCHEDULED`, `APPROVED`), `app/api/services/jobcards/route.ts:249` writes to non-existent `totalPrice`, and legacy staff/appointment endpoints (`app/api/admin/staff/[id]/route.ts`, `actions/staff.ts`) lack tenant/auth enforcement.

---

## 2. Current Architecture Map

### 2.1 Multi-Tenant Storefront & Admin Topology
- **Tenant Storefronts (Merchant-Owned):** `middleware.ts` (lines 261–316) rewrites `subdomain.salesmanpro.store` / `subdomain.salesmanpro.site` and custom domains to `/site/[slug]/...`. Vertical layouts are resolved via `components/site/layouts/siteBodyComponentMap.ts` (`ServicesLayout`, `BookingsLayout`, `BarbershopBookingsLayout`, `DrycleaningBookingsLayout`, `SalonBookingsLayout`, `AutomotiveLayout`, `HealthcareLayout`, `ConsultancyLayout`, `FitnessLayout`).
- **Ghuba Marketplace:** Multi-vendor discovery layer (`/ghuba`, `/ghuba/listings/[id]`, `/ghuba/checkout`) querying `prisma.marketplaceListings` where `showOnGhuba: true`, `ghubaAdminApproved: true`, `ghubaStatus: "APPROVED"`, `status: "ACTIVE"`.
- **Merchant Operations Workspace:** `/admin/[slug]/...` rendered inside `components/AdminLayout.tsx`, with sidebar menus driven by `constant/CATEGORY_MENUS.ts` and vertical resolution via `lib/vertical-dashboard-resolver.ts`.

### 2.2 Database Layer (`prisma/schema.prisma`)
| Domain | Authoritative Models | Legacy / Competing Models | Key Architectural Issues |
|---|---|---|---|
| **Service Catalogue** | `marketplaceListings` (lines 3914–4162) | `Service` (lines 7615–7636, unlinked clinic stub) | `marketplaceListings` mixes retail product fields with service fields; no `ServiceAddon`, `ServiceVariation`, or `ServiceResource` tables; `companyId` is nullable. |
| **Bookings & Requests** | `ServiceBooking` (lines 14782–14858) | `Appointment` (2722), `FinanceAppointment` (8706), `Booking` (9338) | 4 separate booking models with incompatible status enums; no `RecurringBooking` or `QueueTicket` model. |
| **Work Execution** | `ServiceJobCard` (lines 14860–14919) | None | Vertical data (VIN, garments, checklists) dumped into untyped `servicePayload Json?`; no `JobCardLineItem` for parts/labor. |
| **Staff & Scheduling** | `StaffProfile` (7536), `StaffSchedule` (14761), `StaffLeave` (10913) | `TransportShift` (10640, school bus) | Weekly template only; no ad-hoc shift overrides, no holidays model, no physical `Resource` (chairs, bays, rooms). |
| **Customers** | `Consumer` (4422), `Client` (3165) | `User` (3380), `WhatsAppContact` (822) | 3 overlapping customer models; `WhatsAppConversation` has no FK to `Consumer` or `Client`. |
| **Financials** | `CustomerOrder` (4606), `Payment` (2526), `Quotation` (8828), `Invoice` (8730), `TransactionLedger` (2663) | `Transaction` (3342) | Split payment authority between `ServiceBooking` and `CustomerOrder`; `Quotation` has no FK to `ServiceBooking` or `ServiceJobCard`; `CustomerOrder.companyId` and `Payment.companyId` are nullable. |

### 2.3 Backend Engines & APIs
- **Availability Engine (`lib/services/availabilityEngine.ts`):** `calculateServiceAvailability` (lines 107–376) evaluates `Company.serviceBookingPolicies`, `StaffSchedule`, `StaffLeave`, `ServiceBooking` + `Appointment` conflicts, `bufferTimeMinutes`, and `totalCapacity`.
  - *Defects:* UTC date boundary skew (`parseDateBoundsUTC` vs local merchant timezone); unassigned bookings (`assignedStaffId: null`) block **all** staff members instead of consuming 1 capacity unit (lines 316–321); no holiday or physical resource awareness.
- **Lifecycle Engine (`lib/services/serviceLifecycle.ts`):** `createAuthoritativeServiceBooking` (153–400), `transitionServiceBookingStatus` (402–504), `withSlotLock` (26–58).
  - *Strengths:* Redis distributed lock + in-process mutex, idempotency deduplication, strict state machine (`ALLOWED_BOOKING_TRANSITIONS`), structured `auditHistory` JSON, and `NotificationService.publishEvent`.
- **Public Self-Service API (`app/api/services/bookings/public/route.ts`):**
  - *Critical Runtime Bugs:* Calls non-existent `tx.serviceBookingAudit.create(...)` (lines 311, 414), sets invalid enum `RESCHEDULED` (line 298; schema has `RESCHEDULE_REQUESTED`), sets invalid enum `APPROVED` on `ServiceJobStage` (line 341), and passes `actorName` instead of `actorId` (lines 234, 363).
- **Job Cards API (`app/api/services/jobcards/route.ts`):**
  - *Runtime Bug:* Line 249 updates `ServiceBooking.totalPrice` (schema field is `totalAmount`).
- **Service Orders Bridge (`app/api/shop/serviceOrders/route.ts`):**
  - *Transaction Integrity Risk:* Calls `createAuthoritativeServiceBooking` outside `createOrder` transaction and swallows `SlotConflictError` with `console.warn` (lines 277–279), risking a paid order without a reserved slot.

---

## 3. Phase 1 Discovery: The 10 Core Operational Questions

| # | Question | Current Route(s) & Components | Assessment |
|---|---|---|---|
| 1 | **Main entry point for a service business** | `/admin/[slug]` (`app/admin/[slug]/page.tsx`) -> `resolveVerticalTaxonomy` -> `ServiceProviderDashboard.tsx` / `BarbershopDashboardClient.tsx` / `DrycleaningDashboardClient.tsx` | Works as entry, but vertical dashboards contain mock data, dead links, and misrouted actions. |
| 2 | **Where a merchant configures services** | `/admin/[slug]/services` (`app/admin/[slug]/services/page.tsx`, `AdminServicesClient.tsx`, `ServiceListingForm.tsx`) | Persists to `marketplaceListings`. Mixes product and service fields; lacks relational add-ons/resources. |
| 3 | **Where they manage incoming customer requests** | `/admin/[slug]/appointments` (`AdminAppointementsClient.tsx`), `/admin/[slug]/job-cards`, `/admin/[slug]/salesleads`, `/admin/[slug]/whatsapp-inbox` | Fragmented across 4 disconnected screens depending on channel/model. |
| 4 | **Where they manage confirmed appointments** | `/admin/[slug]/appointments` and `/admin/[slug]/calendar` | `/calendar` duplicates `AdminAppointementsClient.tsx` as a list—no visual day/week/staff calendar grid. |
| 5 | **Where they manage walk-ins** | `/admin/[slug]/service-pos` (`AdminPOSClient.tsx`, submits `isWalkIn: true` to `/api/shop/serviceOrders`) or `/admin/[slug]/job-cards` | No inline "New Appointment / Walk-In" modal on `/appointments`; no dedicated queue/ticket board. |
| 6 | **Where they assign staff** | Shifts: `/admin/[slug]/staff-schedules`; Roster: `/admin/[slug]/staff-members`; Per-booking: `/admin/[slug]/service-pos` & `/admin/[slug]/job-cards` | No inline staff assignment dropdown on `/appointments`. |
| 7 | **Where they manage work in progress** | `/admin/[slug]/job-cards` (`app/admin/[slug]/job-cards/page.tsx`) | Functional stage pipeline, but Drycleaning dashboard links to `/orders` instead of `/job-cards`. |
| 8 | **Where they issue quotations** | Dedicated: `/admin/[slug]/quotations` (`QuotationsClient.tsx`); In-flight: `/admin/[slug]/job-cards` ("Send Diagnostic Quotation") | **Critical UX Bug:** `/quotations` is omitted from `CATEGORY_MENUS.ts` sidebar and unlinked from `ServiceBooking`. |
| 9 | **Where they manage service payments** | `/admin/[slug]/companyPaymentsDashboard` (re-exports `/payments`), `/admin/[slug]/service-pos`, `/admin/[slug]/pay-links`, `/site/[slug]/service-provider/trackorder` | Split authority between `ServiceBooking`, `CustomerOrder`, `Invoice`, and `ServiceJobCard`. |
| 10 | **Where they view operational performance** | `/admin/[slug]` (KPIs), `/admin/[slug]/revenuereport`, `/admin/[slug]/analytics`, `/admin/[slug]/analytics-pro` | Some KPIs are hardcoded/approximated (e.g., `ServiceProviderDashboard.tsx` multiplies bookings by `1.5` for hours worked). |

---

## 4. Security, Performance & Reliability Summary

- **Strong Foundations:** `lib/services/serviceLifecycle.ts` (`withSlotLock`, idempotency keys, `ALLOWED_BOOKING_TRANSITIONS`), `app/api/services/bookings/route.ts` (`requireTenant: true`), `app/api/services/jobcards/route.ts` (`existing.companyId === context.companyId`), `workers/cron-worker.ts` (distributed cron lock).
- **Critical Vulnerabilities:**
  - **IDOR in Staff API:** `app/api/admin/staff/[id]/route.ts` (`GET`, `PUT`, `DELETE`, lines 29–134) omits `{ requireAuth: true, requireTenant: true }` and queries `where: { id }` without `companyId`.
  - **Privilege Escalation in Server Action:** `actions/staff.ts` (`addStaffMember`, lines 6–40) lacks session/auth checks and allows creating `ADMIN` users for any `companyId`.
  - **Untrusted `companyId` Params:** `app/api/admin/staff/route.ts`, `app/api/admin/appointments/route.ts`, `app/api/admin/calendar-services/route.ts`, and `app/api/admin/quotations/[id]/route.ts` lack strict `context.companyId` enforcement.
- **Query / Index Gaps:**
  - `lib/services/bookingReminderNotifier.ts` (lines 47–57) queries `{ status: { in: [...] }, bookingDate: { gte, lte } }` without a cross-tenant `@@index([status, bookingDate])`.
  - `app/api/services/bookings/public/route.ts` (line 67) queries `serviceJobCard` by `jobNumber` alone without a standalone `@@index([jobNumber])`.

