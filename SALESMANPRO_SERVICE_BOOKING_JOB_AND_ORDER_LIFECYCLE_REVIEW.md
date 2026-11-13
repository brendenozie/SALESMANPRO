# SalesmanPro Service Booking, Job & Order Lifecycle Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `prisma/schema.prisma`, `lib/services/serviceLifecycle.ts`, `lib/services/availabilityEngine.ts`, `app/api/shop/serviceOrders/route.ts`, `app/api/admin/appointments/**`, `app/api/services/queue/**`, `app/api/services/recurring/**`

---

## 1. Authoritative Ownership & Relationship Analysis

| Concept | Authoritative Model | Legacy / Competing Models | Current Status |
|---|---|---|---|
| **Customer Identity** | `Consumer` (`userId` -> `User`) | `Client` (`B2B/Clinic`), raw `customerName`/`customerPhone` | Split: `ServiceBooking` & `CustomerOrder` use `consumerId`; `Quotation` & `Invoice` use both `clientId` and `consumerId`; `ServiceJobCard` has **no** `consumerId` or `clientId` FK (`schema.prisma:14900-14950`). |
| **Scheduled Slot / Commitment** | `ServiceBooking` | `Appointment`, `FinanceAppointment`, `Booking` | `ServiceBooking` is authoritative; `/api/admin/appointments` now has a P2-3 adapter, but `availabilityEngine` still dual-reads `Appointment` and `ServiceBooking.bookingDate` is not validated against `StaffSchedule` in `createAuthoritativeServiceBooking`. |
| **Operational Work Order** | `ServiceJobCard` | None | `1:N` relation from `ServiceBooking.jobCards` (`bookingId` nullable for walk-ins). |
| **Commercial Order & Payment** | `CustomerOrder` + `Payment` | Direct `ServiceBooking.depositPaid` mutations | `serviceOrders/route.ts` bridges checkout -> `CustomerOrder` -> `ServiceBooking` + `ServiceJobCard`, but `jobcards/route.ts` `collectBalance` bypasses `CustomerOrder` & `Payment`. |

### Recommended Relationship Diagram
```mermaid
erDiagram
    marketplaceListings ||--o{ ServiceBooking : "commercial offering"
    marketplaceListings ||--o{ ServiceJobCard : "optional direct intake"
    Consumer ||--o{ ServiceBooking : "books"
    Consumer ||--o{ CustomerOrder : "places"
    Consumer ||--o{ Quotation : "receives"
    ServiceBooking ||--o{ ServiceJobCard : "spawns 0..N work orders"
    ServiceBooking ||--o{ ServiceBookingItem : "multi-service / add-ons"
    ServiceJobCard ||--o{ ServiceJobCardLineItem : "parts / labor / fees"
    ServiceJobCard ||--o{ Quotation : "generates formal quote"
    Quotation ||--o| Invoice : "converts to"
    CustomerOrder ||--o{ Payment : "settles"
    ServiceBooking }o--o| CustomerOrder : "linked checkout"
    ServiceJobCard }o--o| CustomerOrder : "linked checkout"
```

---

## 2. Lifecycle Findings

### Finding LIFE-01 — Direct `createAuthoritativeServiceBooking` Calls Skip `StaffSchedule` & `StaffLeave` Checks
- **Category:** Booking Lifecycle | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:** `lib/services/serviceLifecycle.ts:248-320` checks `StaffProfile.employmentStatus === "ACTIVE"` and overlapping `ServiceBooking` rows, but does not call `calculateServiceAvailability` or check `StaffSchedule` working hours/breaks or `StaffLeave`/`LeaveRequest`.
- **Business Impact:** Direct API calls to `POST /api/services/bookings` or `Service POS` can book staff on their off-days, breaks, or approved leave.
- **Recommended Solution:** Validate slot eligibility against `StaffSchedule` and unified leave (`StaffLeave` + `LeaveRequest`) inside `createAuthoritativeServiceBooking` (unless `isWalkIn` override is explicitly permitted by policy).

### Finding LIFE-02 — `ServiceJobCard` Lacks `consumerId` Foreign Key
- **Category:** Data Ownership | **Severity:** Medium | **Priority:** P2 | **Confidence:** High
- **Evidence:** `prisma/schema.prisma:14900-14950` stores `customerName` and `customerPhone` on `ServiceJobCard` without `consumerId`. Standalone walk-in job cards cannot be reliably joined to a `Consumer` profile, `Quotation`, or `CustomerOrder` history.
- **Recommended Solution:** Add optional `consumerId String? @db.ObjectId` + `Consumer` relation to `ServiceJobCard` in a future approved phase, populated from `booking.consumerId` or phone lookup.

### Finding LIFE-03 — When Should a Booking Spawn a Job Card?
- **Recommended Rule (By Operating Model):**
  - **Appointment-based (`BARBERSHOP`, `SALON_BEAUTY`, `SPA_MASSAGE`, `CONSULTING_COACHING`)**: Do **not** auto-create a `ServiceJobCard`; `ServiceBooking` + `ServiceQueueTicket` (for walk-ins) are sufficient.
  - **Intake & Processing (`DRYCLEANING_LAUNDRY`, `AUTOMOTIVE_REPAIR`, `APPLIANCE_ELECTRONICS`)**: Always create a `ServiceJobCard` on intake/booking confirmation (1 booking can spawn 1..N job cards per vehicle/item batch).
  - **Field Service (`CLEANING_MAINTENANCE`, `PLUMBING_ELECTRICAL`)**: Create a `ServiceJobCard` when dispatched/on-site for checklists, parts, and completion evidence.

