# SalesmanPro Service Vertical Workflow Analysis

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Scope:** Evaluation of SalesmanPro against the 6 core service business operating models.

---

## 1. Executive Summary

SalesmanPro defines `ServiceVerticalCategory` (11 values in `prisma/schema.prisma:14697-14709`), `ServicePricingModel` (8 values, `14711-14720`), `ServiceBookingStatus` (16 values, `14722-14739`), and `ServiceJobStage` (17 values, `14741-14759`). While this enum foundation anticipates multiple verticals, the actual UI, APIs, and relational schema only partially support appointment and intake businesses, and leave field service, quote-based, queue-based, and recurring businesses weakly supported or unimplemented.

---

## 2. Evaluation Across the 6 Operating Models

### A. Appointment-Based Businesses (Barbershops, Salons, Spas, Consultants)
- **Current Support:** **Partial (~70%)**
- **What Works:**
  - `calculateServiceAvailability` (`lib/services/availabilityEngine.ts`) computes slots from `StaffSchedule` (working days, shifts, breaks), `StaffLeave`, `bufferTimeMinutes`, and `ServiceBooking` conflicts.
  - `ServiceBooking` supports deposits, reminders (`lib/services/bookingReminderNotifier.ts`), WhatsApp booking (`lib/whatsapp/actions/services/getServiceAvailability.ts`), and customer self-service cancellation/rescheduling.
- **Gaps:**
  - **Single-service per booking:** No relational `ServiceBookingItem` / `ServiceAddon` to book multiple services in one visit (e.g., Cut + Color + Blowout) with combined duration.
  - **No physical resource scheduling:** Cannot prevent double-booking of a shared treatment room or barber chair (`Chair Station Status` in `BarbershopDashboardClient.tsx:254-269` is hardcoded mock data).
  - **Calendar UI gap:** `/admin/[slug]/calendar` is a duplicate list view, not a staff/time-slot grid.

### B. Intake & Processing Businesses (Dry Cleaning, Laundry, Electronics/Appliance/Auto Repair)
- **Current Support:** **Partial (~55%)**
- **What Works:**
  - `ServiceJobCard` (`prisma/schema.prisma:14860-14919`) and `app/api/services/jobcards/route.ts` support sequential job numbers (`DRY-...`, `AUTO-...`), 17 `ServiceJobStage` values (`INTAKE`, `DIAGNOSING`, `WASHING`, `DRYING`, `PRESSING`, `IN_REPAIR`, `TESTING`, `QUALITY_CONTROL`, `READY_FOR_COLLECTION`, `DELIVERED`), `diagnosticFindings`, `beforePhotos`/`afterPhotos`, and `customerSignature`.
- **Gaps:**
  - **Unstructured asset/item intake:** Garment counts, care tags, VIN/license plates, IMEI/serial numbers, and pre-existing damage are stored in untyped `servicePayload Json?` with no structured condition checklist or liability waiver.
  - **No itemized parts & labor:** `ServiceJobCard` only has scalar `estimatedLaborCost` and `estimatedPartsCost` — no `JobCardLineItem` table and no inventory deduction from `Product`.
  - **Broken quote approval & balance sync:** `APPROVE_QUOTE` in `app/api/services/bookings/public/route.ts:341` fails on invalid `ServiceJobStage` `"APPROVED"`; `collectBalance` in `jobcards/route.ts:249` fails on non-existent `ServiceBooking.totalPrice`.
  - **Ghuba disconnect:** `app/api/ghuba/checkout/route.ts` does not auto-create a `ServiceJobCard` for intake verticals.

### C. Field Service Businesses (Cleaning, Plumbing, Electrical, Property Maintenance, Pest Control)
- **Current Support:** **Weak (~25%)**
- **What Works:** `ServiceBooking` stores `serviceLocationType` (`ON_SITE`, `CUSTOMER_LOCATION`, `REMOTE`) and `serviceAddress String?`; `ServiceJobStage` includes `CLEANING_IN_PROGRESS` and `DISPATCHED`.
- **Gaps:**
  - No geolocation (`lat`/`lng`), service zones/radii, or travel-time buffers between jobs.
  - No dispatch lifecycle (`EN_ROUTE`, `ARRIVED`, `STARTED`, `COMPLETED`) or technician mobile view.
  - No multi-staff crew/team assignment (`ServiceBooking` and `ServiceJobCard` only have single `assignedStaffId`).
  - No structured checklists (only plain `inspectionNotes String?`).

### D. Quote-Based Businesses (Construction, Design, Consultancy, Large Maintenance)
- **Current Support:** **Disconnected (~35%)**
- **What Works:** `Quotation` and `QuotationItem` (`app/admin/[slug]/quotations/QuotationsClient.tsx`, `app/api/admin/quotations/[id]/route.ts`) provide a mature quoting tool with line items, tax, discounts, PDF export, and `CONVERT_TO_INVOICE`. `ServiceBookingStatus` includes `AWAITING_QUOTE`, `QUOTE_SENT`, `AWAITING_CUSTOMER_ACCEPTANCE`.
- **Gaps:**
  - `/admin/[slug]/quotations` is **missing from the sidebar** in `CATEGORY_MENUS.ts`.
  - `Quotation` has **no foreign key** to `ServiceBooking` or `ServiceJobCard`.
  - No quote revision versioning (`v1`, `v2`), no site-assessment-to-quote workflow, and no milestone/progress billing schedule.

### E. Walk-In & Queue-Based Businesses (Barbershop Walk-Ins, Repair Counters, Laundry Drop-Off)
- **Current Support:** **Weak (~30%)**
- **What Works:** `ServiceBooking` has `isWalkIn Boolean` and `queuePosition Int?`; `/admin/[slug]/service-pos` creates walk-in bookings; `BarbershopDashboardClient.tsx` queries today's walk-ins.
- **Gaps:**
  - No `QueueTicket` model, ticket numbering (`A-01`), wait-time estimation, priority handling, or `WAITING -> CALLED -> SERVING` state machine.
  - No dedicated walk-in check-in button on `/appointments` or customer-facing queue display screen.

### F. Recurring Service Businesses (Scheduled Cleaning, Maintenance Contracts, Coaching Subscriptions)
- **Current Support:** **Unsupported (~5%)**
- **What Works:** Gym/membership `Package` model (`prisma/schema.prisma:9125`) exists separately, unrelated to `ServiceBooking`.
- **Gaps:** Zero support in `ServiceBooking`, `availabilityEngine.ts`, or UI for recurrence rules (`RRULE` / weekly / bi-weekly / monthly), contract validity, automated repeat booking generation, exception handling (skip/reschedule single occurrence), or recurring service invoicing.

---

## 3. Recommended Configurable Vertical Framework

Rather than hardcoding separate dashboards or exposing all 17 `ServiceJobStage` values to every business, SalesmanPro should share **one core platform** (Catalogue, Availability, Booking, Customer, Staff, Financials, Comms) and configure **Vertical Profiles** that toggle:
1. **Booking Mode:** `TIME_SLOT` | `DROP_OFF_INTAKE` | `SITE_DISPATCH` | `QUOTE_REQUEST` | `QUEUE_WALK_IN` | `RECURRING_CONTRACT`
2. **Allowed Job Stages:** Subset of `ServiceJobStage` relevant to the vertical (e.g., Salon uses `CHECKED_IN -> IN_PROGRESS -> COMPLETED`; Drycleaning uses `INTAKE -> WASHING -> DRYING -> PRESSING -> QUALITY_CONTROL -> READY_FOR_COLLECTION -> DELIVERED`; Auto Repair uses `INTAKE -> DIAGNOSING -> ESTIMATED -> AWAITING_APPROVAL -> IN_REPAIR -> TESTING -> READY_FOR_COLLECTION -> COMPLETED`).
3. **Structured Intake Schema:** Typed/validated templates for Asset/Vehicle, Garment/Laundry, Property/Site, or Consultation Brief.

