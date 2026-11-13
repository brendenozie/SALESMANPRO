# SalesmanPro Service Management Gap Analysis

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Scope:** Consolidated capability, data-model, UX, and reliability gaps across all 12 service-management evaluation areas.

---

## 1. Critical Runtime, Data-Integrity & Security Gaps (Observed in Code)

| Area | File & Line | Gap Description | Impact |
|---|---|---|---|
| **Public Self-Service API** | `app/api/services/bookings/public/route.ts:311,414` | Calls non-existent `tx.serviceBookingAudit.create(...)` (`ServiceBooking.auditHistory` is a `Json?` field). | Reschedule and balance settlement crash at runtime. |
| **Public Self-Service Enums** | `app/api/services/bookings/public/route.ts:298,341` | Sets `RESCHEDULED` (schema has `RESCHEDULE_REQUESTED`) and `ServiceJobStage` `APPROVED` (not in enum). | Status/stage transitions fail validation. |
| **Audit Actor Field** | `app/api/services/bookings/public/route.ts:234,363` | Passes `actorName` instead of `actorId` to `transitionServiceBookingStatus`. | `actorId` recorded as `undefined` in `auditHistory`. |
| **Job Card Balance Sync** | `app/api/services/jobcards/route.ts:249` | Updates `ServiceBooking.totalPrice` (schema field is `totalAmount`). | `collectBalance` fails at runtime. |
| **Order/Booking Atomicity** | `app/api/shop/serviceOrders/route.ts:277-279` | `createAuthoritativeServiceBooking` runs outside `createOrder` transaction; `SlotConflictError` swallowed with `console.warn`. | Customer can be charged without a reserved booking slot. |
| **Staff IDOR Vulnerability** | `app/api/admin/staff/[id]/route.ts:29-134` | Missing `{ requireAuth: true, requireTenant: true }` and `companyId` filter on `GET`/`PUT`/`DELETE`. | Cross-tenant read/modify/delete of staff records. |
| **Staff Action PrivEsc** | `actions/staff.ts:6-40` | `addStaffMember` lacks session auth check and accepts arbitrary `companyId` and `ADMIN` role. | Unauthorized admin user creation. |
| **Tenant Scoping Gaps** | `app/api/admin/staff/route.ts`, `appointments/route.ts`, `calendar-services/route.ts`, `quotations/[id]/route.ts` | Trust client-supplied `companyId` or ID without `context.companyId` check. | Cross-tenant data exposure/mutation. |

---

## 2. Functional & Architectural Gaps by Domain

### 2.1 Service Catalogue & Configuration
- **No dedicated service schema:** Uses 108-column `marketplaceListings` (`companyId` nullable); `Service` model (`prisma/schema.prisma:7615`) is an unlinked clinic stub.
- **Missing relational entities:** No `ServiceAddon`, `ServiceVariation`, `ServicePackage` (only gym `Package` and `TourPackage`), or `ServiceResource`.

### 2.2 Bookings, Appointments & Requests
- **4 competing booking models:** `ServiceBooking`, `Appointment`, `FinanceAppointment`, `Booking` with incompatible status enums.
- **3 competing customer models:** `Consumer`, `Client`, `User`; `WhatsAppConversation` lacks FK to `Consumer`/`Client`.
- **No multi-service visits:** Cannot book multiple services in one visit with summed duration.
- **No recurring bookings:** Zero `RRULE` / interval / repeat-booking / exception support.
- **No queue engine:** Only `isWalkIn` boolean and `queuePosition Int?`; no `QueueTicket`, wait-time estimator, or queue board.

### 2.3 Calendar & Availability
- **Calendar UI is a list:** `/admin/[slug]/calendar` duplicates `/appointments` (`AdminAppointementsClient.tsx`) — no Day/Week/Month/Staff/Resource grid.
- **Availability disparity:** Staff calendar does not query `calculateServiceAvailability`, so shifts, breaks, leave, and open slots are invisible.
- **Timezone skew:** `lib/services/availabilityEngine.ts` (`parseDateBoundsUTC`) uses UTC hours for same-day notice filtering, causing a 3-hour offset in East Africa (UTC+3).
- **Unassigned booking bug:** `availabilityEngine.ts:316-321` treats `assignedStaffId: null` as conflicting with **all** staff members.
- **Missing:** Public/store holidays, ad-hoc shift overrides, multiple daily breaks, and physical resource capacity.

### 2.4 Staff & Resource Management
- No physical `Resource` model (chairs, bays, rooms, equipment).
- No skill-to-service eligibility matrix (`StaffProfile` <-> `Service`).
- No service commission rules engine tied to completed bookings/job cards.

### 2.5 Service Delivery & Job Management
- `ServiceJobCard.servicePayload Json?` is untyped (no structured vehicle/garment/device/property intake checklists).
- No `JobCardLineItem` for itemized parts & labor or inventory deduction.
- Drycleaning dashboard links to retail `/orders` instead of `/job-cards`.

### 2.6 Financial & Commercial Workflows
- `/admin/[slug]/quotations` is **missing from `CATEGORY_MENUS.ts` sidebar**.
- `Quotation` has no FK to `ServiceBooking` or `ServiceJobCard`.
- Split payment authority between `ServiceBooking` (`depositAmount`, `totalAmount`, `paymentStatus`) and `CustomerOrder` (`totalFinalPrice`, `paymentStatus`).

### 2.7 Dashboards, Navigation & Ghuba
- `AdminLayout.tsx:218-222` aliases shadow tailored `"Barbershop Store"` and `"Dry Cleaning"` menus in `CATEGORY_MENUS.ts`.
- Dead links in `ServiceProviderDashboard.tsx` (`/feedback`, `/timesheet`) and hardcoded mock data in `BarbershopDashboardClient.tsx:254-269`.
- Triple customer routes (`/consumers`, `/storeclients`, `/clients`).
- Ghuba checkout (`app/api/ghuba/checkout/route.ts`) does not create `ServiceJobCard` for intake verticals, and `app/api/ghuba/orders/[orderId]/confirm/route.ts` does not transition `ServiceBooking`.

