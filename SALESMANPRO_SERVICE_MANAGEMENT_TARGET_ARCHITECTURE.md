# SalesmanPro Service Management Target Architecture

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Design Principle:** One shared operational platform for all service businesses, with contextual vertical profiles—never duplicated dashboards or exposed internal data models.

---

## 1. Target Information Architecture & Navigation

Replace the fragmented/shadowed `Barbershop`, `Drycleaning`, and `Service Provider` menus with **one unified Service Operations Workspace** in `AdminLayout.tsx` + `CATEGORY_MENUS.ts`:

1. **Overview** (`/admin/[slug]`): Unified dashboard with live KPIs, quick actions (`+ New Booking`, `+ Walk-In / Intake`, `+ New Quote`), and a vertical-contextual widget (Queue Board for Barbershop/Walk-In, Stage Pipeline for Drycleaning/Auto, Dispatch Board for Field Service).
2. **Schedule & Bookings**:
   - **Calendar** (`/calendar`): Real interactive Day / Week / Month / Staff-Swimlane / Resource grid powered by `calculateServiceAvailability`.
   - **Bookings & Requests** (`/appointments`): Unified list/board with inline staff assignment, status transitions, and `+ New Booking`.
   - **Walk-In Queue** *(shown for walk-in verticals)*.
3. **Jobs & Work Orders** (`/job-cards` — labeled *Job Cards*, *Garment Tickets*, or *Work Orders* per vertical, showing only that vertical's relevant stages).
4. **Catalogue** (`/services` & `/categories`): Services, pricing models, durations, add-ons, packages, and Ghuba publication toggle.
5. **Customers** (`/consumers` — single canonical directory merging `Consumer` & `Client` views, with booking history, job cards, quotes, and WhatsApp threads).
6. **Team & Resources** (`/staff-members`, `/staff-schedules`, plus Resource/Station management).
7. **Sales & Finance**: **Quotations** (`/quotations`), **Invoices** (`/invoices`), **Payments** (`/payments`), **Service POS** (`/service-pos`), **Pay Links** (`/pay-links`).
8. **Channels**: Storefront Builder, Ghuba Marketplace, WhatsApp Engine.
9. **Reports & Settings**: Revenue, Utilization, Booking Policies.

*(Hide irrelevant retail/transport menus like `Transport -> Fuel Logs` unless explicitly enabled by the tenant.)*

---

## 2. Target Data Model Relationships (Recommended)

```
Company (Tenant)
 ├── ServiceDefinition (Operational: duration, buffer, pricingModel, verticalProfile, requiredResources, addons)
 │     └── 1:1 / 1:N ──▶ marketplaceListings (Commercial Channel Projection for Storefront & Ghuba)
 ├── ServiceResource (Physical: Chair 1, Bay 2, Room A, capacity)
 ├── StaffProfile ──▶ StaffSchedule + StaffShiftOverride + StaffLeave + ServiceEligibility
 ├── HolidayCalendar (Tenant & public holidays)
 ├── Consumer (Canonical Customer Profile, linked to WhatsAppContact & User)
 └── ServiceBooking (Authoritative Reservation & Request)
       ├── ServiceBookingItem[] (Multi-service visits & add-ons)
       ├── RecurrenceRule? (Recurring series & exceptions)
       ├── QueueTicket? (Walk-in ticket # & wait state)
       ├── ServiceJobCard? (Operational Execution: vertical stages, typed intake, JobCardLineItem[])
       ├── Quotation? (Linked commercial estimate & revisions)
       └── CustomerOrder (Authoritative Financial Ledger: Invoice, Payment[], TransactionLedger, Ghuba settlement)
```

### Key Consolidation Decisions
1. **Unify Booking Models:** Migrate/converge `Appointment`, `FinanceAppointment`, and `Booking` onto `ServiceBooking` (using `vertical` + `bookingMode` to distinguish clinic, advisory, salon, field, and intake bookings).
2. **Separate Commercial Listing from Operational Service:** Keep `marketplaceListings` for Ghuba & storefront discovery/moderation, backed by an operational `ServiceDefinition` (or strictly scoped service config) so Ghuba compatibility is 100% preserved without 108 retail columns polluting service setup.
3. **Single Financial Authority:** `CustomerOrder` + `Payment` + `Invoice` own all money movement (deposits, progress payments, balance settlements, refunds); `ServiceBooking` and `ServiceJobCard` reference `orderId` and derive/sync payment summaries from it rather than maintaining competing totals.
4. **Enforce Non-Null `companyId`:** Make `companyId` mandatory on `CustomerOrder`, `Payment`, `Invoice`, `marketplaceListings`, and `WhatsAppConversation` (or enforce strict tenant-scoped Prisma middleware).

---

## 3. Target Vertical-Specific Operating Profiles

| Vertical Profile | Booking Mode | Active Job Stages | Specialized Intake / UI |
|---|---|---|---|
| **Appointment (Salon, Barber, Spa, Consultant)** | `TIME_SLOT` (+ optional `QUEUE_WALK_IN`) | `CHECKED_IN -> IN_PROGRESS -> COMPLETED` | Multi-service selection, Staff/Chair picker, Live Walk-In Queue |
| **Intake & Processing (Drycleaning, Laundry, Auto/Electronics Repair)** | `DROP_OFF_INTAKE` (+ optional `TIME_SLOT`) | `INTAKE -> DIAGNOSING -> ESTIMATED -> AWAITING_APPROVAL -> [WASHING/IN_REPAIR] -> QUALITY_CONTROL -> READY_FOR_COLLECTION -> DELIVERED` | Typed asset/garment/vehicle intake form, `JobCardLineItem` parts/labor, photo evidence |
| **Field Service (Cleaning, Plumbing, Electrical, Maintenance)** | `SITE_DISPATCH` | `INTAKE -> DISPATCHED -> IN_PROGRESS -> SUPERVISOR_REVIEW -> COMPLETED` | Address + lat/lng, travel buffer, crew assignment, completion checklist & signature |
| **Quote-Based (Construction, Design, Large Projects)** | `QUOTE_REQUEST` | `INTAKE -> DIAGNOSING -> ESTIMATED -> AWAITING_APPROVAL -> IN_PROGRESS -> COMPLETED` | Site assessment, versioned `Quotation` -> `Invoice` milestones |
| **Recurring (Contracts, Scheduled Cleaning)** | `RECURRING_CONTRACT` | Inherits from vertical | `RecurrenceRule` generator, skip/reschedule single occurrence |

---

## 4. Target Ghuba & Storefront Integration

- **Storefront (`/site/[slug]/...`):** Clean service-native URLs (`/services`, `/book`, `/my-booking`) with multi-service cart, tenant-timezone availability, and working self-service reschedule/cancel/quote-approval/balance-pay.
- **Ghuba Marketplace (`/ghuba/...`):**
  1. `app/api/ghuba/checkout/route.ts` validates slot/intake atomically with `CustomerOrder` + `ServiceBooking` + `ServiceJobCard` (auto-created for intake verticals).
  2. `app/api/ghuba/orders/[orderId]/confirm/route.ts` calls `transitionServiceBookingStatus()` so merchant accept/decline stays in sync with `ServiceBooking`.

