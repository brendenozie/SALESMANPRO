# SalesmanPro Service Booking & Appointment UX Audit

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Scope:** End-to-end merchant and customer booking, scheduling, calendar, and self-service UX.

---

## 1. Customer Booking Journey Audit (Storefront & Ghuba)

Tenants have their own storefronts (`/site/[slug]/...` via `middleware.ts`) in addition to the shared Ghuba Marketplace (`/ghuba/...`). Both channels feed into `ServiceBooking`.

### 1.1 Storefront Journey (`/site/[slug]/service-provider/...` & `/site/[slug]/bookings/...`)
1. **Discovery & Detail:** `app/site/[slug]/service-provider/products/[id]/ProductDetail.tsx` displays service details, pricing tiers (`SERVICE_TIERS`), ratings, and booking CTA.
   - *Friction:* Uses retail e-commerce terminology (`products`, `trackorder`) in URLs and components, which feels unnatural for salons, clinics, or consultants.
2. **Date, Time & Staff Selection:** `app/site/[slug]/service-provider/checkout/CheckoutClient.tsx` (line 613) calls `GET /api/services/availability`. Supports `ON_SITE`, `CUSTOMER_LOCATION`, and `REMOTE` modes.
   - *Friction:* Single-service checkout model; customers cannot easily stack multiple services in one visit (e.g., Haircut + Beard Trim + Wash) with combined duration calculation.
   - *Friction:* Timezone skew in `lib/services/availabilityEngine.ts` (`parseDateBoundsUTC` + `now.getUTCHours()`) can hide or expose invalid same-day slots by 3 hours in East Africa (UTC+3).
3. **Guest vs. Authenticated Checkout:** Auto-fills from `useSession()` if signed in, or accepts guest `name`, `phone`, `email`. Supports M-Pesa STK Push, Paystack, Stripe, PayPal, Ghuba Pay, and Pay at Store.
   - *Risk:* `POST /api/shop/serviceOrders` creates `CustomerOrder` and processes payment before `createAuthoritativeServiceBooking()`, catching slot conflicts with `console.warn` — a customer can pay and still fail to get a slot.
4. **Tracking & Self-Service:** `app/site/[slug]/service-provider/trackorder/page.tsx` (`components/site/ServiceBookingTracker.tsx`) allows lookup by `bookingReference` / `jobNumber` + `phone`.
   - *Critical Defect:* Clicking **Reschedule**, **Approve Quote**, or **Settle Balance** hits `PATCH /api/services/bookings/public` (`app/api/services/bookings/public/route.ts`), which currently crashes on non-existent `tx.serviceBookingAudit.create` (lines 311, 414) and invalid enum values (`RESCHEDULED` at line 298, `APPROVED` at line 341).

### 1.2 WhatsApp AI Booking Journey
- **Implementation:** `lib/whatsapp/ai/whatsappAI.ts`, `lib/whatsapp/actionRouter.ts`, `lib/whatsapp/actions/services/getServiceAvailability.ts`.
- **What Works:** AI supports `search_services`, `get_service_availability` (using `calculateServiceAvailability`), `create_service_booking` (using `createAuthoritativeServiceBooking` with idempotency key `wa-${conversationId}-${date}-${timeSlot}`), `confirm_service_booking`, and `cancel_service_booking`.
- **Gaps:** `WhatsAppConversation` has no foreign key to `Consumer` or `Client`, relying on phone-number matching.

---

## 2. Merchant Booking & Calendar Experience Audit

### 2.1 Appointments vs. Calendar Duplication
- **Observed Behavior:** `/admin/[slug]/appointments` (`app/admin/[slug]/appointments/page.tsx`) and `/admin/[slug]/calendar` (`app/admin/[slug]/calendar/page.tsx`) both render `AdminAppointementsClient.tsx`.
- **Missing Calendar Capabilities:**
  - No interactive Day / Week / Month visual grid.
  - No Staff Swimlane / Resource Calendar view.
  - **Availability Disparity:** `AdminAppointementsClient.tsx` (lines 68–100) only renders existing `ServiceBooking` and `CustomerOrder` rows. It does **not** call `calculateServiceAvailability`, so staff cannot see working shifts, lunch breaks, approved leave, or open capacity blocks on their calendar.
  - **No "New Appointment" Action:** Receptionists cannot create a phone/in-person booking directly from `/appointments` or `/calendar`; they are forced into `/service-pos`.
  - **No Inline Staff Reassignment:** `/appointments` lacks an inline staff assignment dropdown.

### 2.2 Walk-In & Queue Experience
- **Observed Behavior:** Walk-ins are created via `/admin/[slug]/service-pos` (`isWalkIn: true`) or `/admin/[slug]/job-cards`.
- **Gaps:** No live queue board (`WAITING` -> `CALLED` -> `SERVING` -> `COMPLETED`), no ticket numbers (`A-01`), no dynamic wait-time estimates, and `BarbershopDashboardClient.tsx` "Add Walk-In Client" links to `/clients` (a real-estate inquiry mockup).

### 2.3 Staff & Resource Scheduling Experience
- **What Works:** `/admin/[slug]/staff-schedules` (`app/api/services/schedules/route.ts`) allows configuring weekly `StaffSchedule` (`dayOfWeek`, `startTime`, `endTime`, `breakStart`, `breakEnd`, `isWorking`).
- **Gaps:**
  - Weekly template only — no date-specific shift overrides, split shifts, or multiple breaks per day.
  - No holiday calendar (public holidays or store closures).
  - No physical resource scheduling (barber chairs, treatment rooms, hydraulic lifts, wash stations).

---

## 3. Customer & Merchant Terminology Audit

| Internal / Technical Term Exposed | Current Location | Business-Friendly Replacement |
|---|---|---|
| `trackorder` / `products` | `/site/[slug]/service-provider/trackorder`, `/products/[id]` | `/book`, `/services/[id]`, `/my-booking` |
| `ServiceBooking` vs `Appointment` vs `CustomerOrder` | Sidebar (`Bookings -> Manage Appointments`), `/orders`, `/appointments` | Unified **Bookings & Calendar** |
| `consumers` vs `storeclients` vs `clients` | Sidebar (`/consumers`), Dashboards (`/storeclients`, `/clients`) | Unified **Customers** |
| `ServiceJobCard` | `/admin/[slug]/job-cards` | Contextual: **Job Cards** (Auto/Repair), **Garment Tickets** (Drycleaning), **Work Orders** (Field Service) |

---

## 4. UX Recommendations Summary

1. **Fix Broken Self-Service Flows (P0):** Repair `app/api/services/bookings/public/route.ts` (remove `serviceBookingAudit`, use `RESCHEDULE_REQUESTED` / `auditHistory`, fix `ServiceJobStage` enum and `actorId`).
2. **Replace `/calendar` Duplicate with a Real Interactive Scheduler (P1):** Build Day / Week / Staff-Column / Resource views backed by `calculateServiceAvailability` so staff shifts, breaks, leave, and open slots are visible, with click-to-book and drag-to-reschedule.
3. **Add Direct Booking & Walk-In Creation to `/appointments` (P1):** Allow receptionists to book appointments and walk-ins without navigating to POS.
4. **Support Multi-Service Visits (P1):** Allow customers and receptionists to select multiple services in one booking with summed duration and itemized pricing.
5. **Fix Timezone & Unassigned-Slot Logic in `availabilityEngine.ts` (P0):** Use tenant local timezone and count unassigned bookings as 1 capacity unit rather than blocking all staff.

