# SalesmanPro — Service Booking, Order & Job Linkage Review (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Evaluation of `marketplaceListings`, `ServiceBooking`, `CustomerOrder`, `ServiceJobCard`, `appointments/`, `service-pos/`, Ghuba listings, and the two required intake paths (Path A: Existing Booking/Order; Path B: Walk-In / New Service).  
**Status:** Read-only architecture & readiness audit.

---

## Verified Findings

### `JC-LINK-01` — `app/admin/[slug]/appointments/page.tsx` Silently Drops All `ServiceBooking` Rows
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/appointments/page.tsx:52-60` and `prisma/schema.prisma:3942`.
- **Current Behavior:** `appointments/page.tsx:58` queries `prisma.serviceBooking.findMany` with `include: { marketplaceListing: { select: { title: true } } }`. However, `marketplaceListings` has `name`, **not** `title`. Prisma throws a validation error, and `.catch(() => [])` on line 60 silently swallows it and returns `[]`.
- **Root Cause:** Field name mismatch (`title` vs `name`) masked by `.catch(() => [])`.
- **Business Impact:** Appointments dashboard fails to display `ServiceBooking` records, breaking operational visibility into scheduled bookings that need job cards.
- **Recommendation:** Change `select: { title: true }` to `select: { name: true }` and log errors instead of silently swallowing them.
- **Existing Infrastructure to Reuse:** `app/admin/[slug]/appointments/page.tsx`.
- **Compatibility Risks:** None; fixes an active runtime query failure.
- **Acceptance Criteria:** `/admin/[slug]/appointments` loads and renders `ServiceBooking` rows with their `marketplaceListing.name`.

---

### `JC-LINK-02` — `AdminAppointementsClient.tsx` Sends `bookingId` Instead of `id` to `PATCH /api/services/bookings`
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/appointments/AdminAppointementsClient.tsx:172, 380` and `app/api/services/bookings/route.ts:202, 214`.
- **Current Behavior:** `AdminAppointementsClient` sends `{ bookingId: id, status: nextRaw }`, whereas `PATCH /api/services/bookings` destructures `const { id, status } = body`.
- **Root Cause:** Payload key mismatch between client and route handler.
- **Business Impact:** Status updates from the Appointments UI fail validation.
- **Recommendation:** Send `{ id, status: nextRaw }` (or accept `id || bookingId` in `PATCH /api/services/bookings`).
- **Existing Infrastructure to Reuse:** `app/api/services/bookings/route.ts`.
- **Compatibility Risks:** None.
- **Acceptance Criteria:** Booking status transitions from `/admin/[slug]/appointments` succeed with HTTP `200`.

---

### `JC-LINK-03` — Service POS Queries `marketplaceListings` Without Filtering `itemType: "SERVICE"`
- **Priority:** P2 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/service-pos/page.tsx:128-145` and `prisma/schema.prisma:3930`.
- **Current Behavior:** `service-pos/page.tsx` queries `isAvailable: true, status: "ACTIVE"` without `itemType: "SERVICE"`, mixing physical products into the Service POS catalog.
- **Root Cause:** Query predated the `marketplaceListings.itemType` discriminator.
- **Business Impact:** Staff in Service POS see retail products mixed with services.
- **Recommendation:** Filter Service POS listings by `itemType: "SERVICE"` (with fallback only for legacy unmigrated service categories if needed).
- **Existing Infrastructure to Reuse:** `marketplaceListings.itemType` (`prisma/schema.prisma:3930`).
- **Compatibility Risks:** Low; ensure existing service listings have `itemType = "SERVICE"`.
- **Acceptance Criteria:** Service POS displays only `SERVICE` listings (plus any `?jobCardId=` settlement item).

---

### `JC-LINK-04` — No Unified Entry Point Linking Bookings, Orders, and Walk-Ins into One Job-Card Workflow
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/job-cards/page.tsx`, `app/api/shop/serviceOrders/route.ts:296-323`, and `app/api/services/bookings/route.ts`.
- **Current Behavior:**
  - `POST /api/shop/serviceOrders` auto-creates a `ServiceJobCard` only when `createJobCard === true` or `(isPos && profile.requiresJobCard)`.
  - Website/Ghuba `ServiceBooking`s (`POST /api/services/bookings`) never auto-create a job card, and neither `/appointments` nor `/job-cards` lets staff pick an existing booking/order to open or create its job card.
  - Conversely, `POST /api/services/jobcards` has no duplicate guard if a job card already exists for `bookingId` or `orderId`.
- **Root Cause:** Three entry points (POS `serviceOrders`, Website/Ghuba `bookings`, and manual `/job-cards`) were built independently without a shared convergence rule.
- **Business Impact:** Staff risk creating duplicate job cards for an already-bridged booking, or creating an unnecessary `ServiceBooking` for an unscheduled drop-off repair.
- **Recommendation:** Implement **two distinct intake paths** converging on one `ServiceJobCard` record:

#### Path A — Existing Booking or Service Order
1. Search existing `ServiceBooking` or `CustomerOrder` by booking reference, customer phone/name, or date (`GET /api/services/bookings`).
2. Display: Customer, Service (`marketplaceListing.name`), Scheduled Date/Time, Channel (`WEBSITE`, `GHUBA`, `POS`), Deposit Paid, Booking Status, and existing Job Card badge (`jobCards[0]?.jobNumber`).
3. **Rule:** If a `ServiceJobCard` already exists for that `bookingId` / `orderId`, **open it** (do not create a duplicate). If none exists, create one pre-populated with `bookingId`, `orderId`, `marketplaceListingId`, `consumerId`, `customerName`, `customerPhone`, `assignedStaffId`, and `vertical`.

#### Path B — Walk-In or New Service Intake
1. Select or create Customer (`POSCustomerSelector`).
2. Select Service (`marketplaceListings` where `itemType = "SERVICE"`, or vertical-only walk-in service).
3. Choose **Operating Mode** (guided by `profile.defaultBookingMode` and `profile.requiresJobCard`):
   - **Unscheduled Drop-Off / Walk-In Repair or Laundry (`requiresJobCard: true`, no time slot needed):** Create `ServiceJobCard` directly (`bookingId: null`) — **do NOT force-create a fake `ServiceBooking`**.
   - **Scheduled Appointment (`TIME_SLOT` / `SITE_DISPATCH`):** Create `ServiceBooking` via `createAuthoritativeServiceBooking` first, then create `ServiceJobCard` if `requiresJobCard` or staff checks *"Create Job Card"*.
   - **Quick Walk-In (`BARBERSHOP` / `SALON_BEAUTY`, `requiresJobCard: false`):** Route to Service POS / Walk-In Queue instead of forcing a job card.

#### Cardinality & Multi-Service Rules
- **Default cardinality:** 1 `ServiceBooking` -> at most 1 active `ServiceJobCard` for standard single-service jobs (enforced by lookup before creation).
- **Multi-item bookings / multiple jobs:** `ServiceBooking` supports `ServiceBookingItem[]`; if a booking or service requires separate workshop tracking (e.g., 2 distinct appliances or vehicles under one order), allow explicitly creating an additional `ServiceJobCard` with a clear warning/confirmation rather than accidental duplication.
- **Convergence Guarantee:** Whether a job card is auto-created by POS (`serviceOrders`), opened from a Website/Ghuba `ServiceBooking`, or created manually as a walk-in on `/job-cards`, it lands in the **exact same `ServiceJobCard` record**, follows the same `VERTICAL_PROFILES` stage machine, uses the same `ServiceJobCardLineItem` parts/labor, generates the same `Quotation` + `?token=` approval flow, and settles through `/admin/[slug]/service-pos?jobCardId=...`.

