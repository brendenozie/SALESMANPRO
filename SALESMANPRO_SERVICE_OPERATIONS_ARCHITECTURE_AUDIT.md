# SalesmanPro Service Operations Architecture Audit

**Phase:** 0 — Comprehensive Architecture, Workflow, UX & Implementation Readiness Audit  
**Status:** READ-ONLY AUDIT (No code, schema, or database changes made)  
**Verification Basis:** Direct repository inspection + `tests/service-management.test.ts` (8/8 mocked lifecycle/availability tests passed; live MongoDB transactions, UI interactions, and `jobcards/route.ts` runtime behavior remain unverified).

---

## 1. Executive Architectural Assessment

SalesmanPro has strong core booking & availability primitives (`ServiceBooking`, `lib/services/availabilityEngine.ts`, `lib/services/serviceLifecycle.ts`), a multi-vertical profile registry (`lib/services/verticalProfiles.ts`), and mature commerce/inventory/POS subsystems (`CustomerOrder`, `createOrder`, `processOrderPayment`, `syncAuthoritativePayment`, `executeStockMutation`, `Service POS`, `NotificationService`).

However, **the Service Operations & Job-Card subsystem is only partially connected** to those underlying engines:
1. **`ServiceJobCard` (`app/admin/[slug]/job-cards/page.tsx` + `app/api/services/jobcards/route.ts`) operates as a standalone stage board** with a verified field-name data-loss bug (`intakeNotes`/`estimatedAmount` vs `inspectionNotes`/`estimatedLaborCost`/`finalAmount`), no backend stage transition enforcement, no `ServiceJobCardLineItem` API/UI wiring, and a stubbed `collectBalance` flag.
2. **Service Catalogue & `marketplaceListings` lack a service discriminator (`itemType`)**, causing `service-pos` and `/services` to mix retail and service listings (and fall back to global cross-tenant listings when empty). Meanwhile, a separate `Service` model (`app/api/admin/health-services/route.ts`) exists in isolation.
3. **Customer & Staff models have split ownership**: `Client` vs `Consumer` across `Quotation`/`Invoice` vs `ServiceBooking`/`CustomerOrder`; `LeaveRequest` (`/api/admin/leave`) vs `StaffLeave` (`availabilityEngine.ts`); and `StaffProfile` lacks service-eligibility/skills mapping.
4. **Critical security & financial integrity gaps** exist in adjacent endpoints (`DELETE /api/admin/quotations/[id]`, `GET/PATCH /api/admin/invoices/[id]`, `/api/pos/mpesa/stkpush`, `/api/pos/mpesa/status`, unauthenticated price/deposit fields on `POST /api/services/bookings`, and `context.companyId` bypass in `/api/admin/appointments`).

---

## 2. Capability Classification Matrix (1–7 Scale)

| Capability | Authoritative Files & Symbols | Class (1–7) | Evidence Summary |
|---|---|---|---|
| Booking Creation, Slot Lock & Idempotency | `lib/services/serviceLifecycle.ts:162-442` (`createAuthoritativeServiceBooking`) | **1** | Atomic `$transaction` + `withSlotLock`, idempotency, Ghuba attribution, tested in `tests/service-management.test.ts:275-346`. |
| Booking State Machine | `lib/services/serviceLifecycle.ts:76-93, 444-545` (`transitionServiceBookingStatus`) | **1** | Enforces `ALLOWED_BOOKING_TRANSITIONS`, appends `auditHistory`, tested in `tests/service-management.test.ts:348-392`. |
| Availability Engine | `lib/services/availabilityEngine.ts:108-409` (`calculateServiceAvailability`) | **2 / 3** | Enforces shifts, breaks, `StaffLeave`; `resourceId` check (`291-307`) never fires because `select` omits `resourceId` (`225-231`); ignores `LeaveRequest`. |
| Job Card API (`GET`) | `app/api/services/jobcards/route.ts:31-70` | **2** | Tenant-isolated (`companyId`); omits `lineItems` and `quotations`; untested. |
| Job Card API (`POST` / `PATCH`) & UI | `app/api/services/jobcards/route.ts:72-277`; `app/admin/[slug]/job-cards/page.tsx:50-448` | **3** | Confirmed `intakeNotes`/`estimatedAmount` data-loss bug; no stage transition validation; untested. |
| `collectBalance` Settlement | `app/api/services/jobcards/route.ts:184, 244-252` | **5** | Only flips `serviceBooking.depositPaid = true`; leaves `paymentStatus: PENDING`, creates no `Payment`/`CustomerOrder`, no-op for standalone jobs. |
| `ServiceJobCardLineItem` & Parts Stock | `prisma/schema.prisma:15003-15016` | **6** | Schema-only; zero API/UI/inventory integration (`executeStockMutation` never called). |
| Customer Tracking & Quote Approval | `components/site/ServiceBookingTracker.tsx`; `app/api/services/bookings/public/route.ts` | **3 / 4** | Quote approval works with hardcoded stages and no notification; **quote rejection is missing**; `?ref=&phone=` has weak 6-digit suffix check and global fallback if slug/companyId omitted. |
| Quotation & Invoice Integration | `app/api/admin/quotations/**`, `app/api/admin/invoices/**` | **3** | `Quotation` has `bookingId`/`jobCardId` and `CONVERT_TO_INVOICE`; `DELETE /api/admin/quotations/[id]` and `/api/admin/invoices/[id]` lack auth/tenant checks. |
| Service POS & `serviceOrders` Bridge | `app/admin/[slug]/service-pos/AdminPOSClient.tsx`; `app/api/shop/serviceOrders/route.ts` | **3** | Drops `assignedStaffId` (`serviceOrders` reads `staffId`); `receiptMode`/`skipEtims`/`customerPin` stored but never sent to eTIMS; M-Pesa double-push risk. |
| Ghuba Service Attribution | `lib/marketplace/publicationService.ts`; `app/ghuba/productlist/[id]/ProductPageClient.tsx` | **3** | `normalizeOrderChannel("GHUBA")` rewrites `"GHUBA"` to `"WEBSITE"` (`serviceLifecycle.ts:144-160`); `syncApprovedSharedFields` has `createdListing` `ReferenceError` (`388`). |
| Walk-In Queue & POS CFD | `app/api/services/queue/route.ts`, `public/route.ts`, `app/pos/cfd/page.tsx`, `POSWalkInQueueDrawer.tsx` | **2** | PII-safe public endpoint, CFD lobby board, and WhatsApp fire-and-forget alerts implemented; untested at runtime. |

---

## 3. Core Architectural Findings

### Finding ARCH-01 — `ServiceJobCard` Disconnected from `Quotation`, `Invoice`, `Inventory`, and `Service POS`
- **Category:** Service Architecture & Data Ownership | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Current Behavior:** `ServiceJobCard` tracks stages and lump-sum `estimatedLaborCost`/`estimatedPartsCost`/`finalAmount`, while `Quotation` (`jobCardId`), `ServiceJobCardLineItem`, `InventoryItem`, and `Service POS` operate independently.
- **Evidence:** `app/api/services/jobcards/route.ts` never queries `lineItems`, `quotations`, or `executeStockMutation` (`lib/inventory/inventory-service.ts`). `collectBalance` (`route.ts:244-252`) mutates `serviceBooking.depositPaid` directly without creating a `Payment` or `CustomerOrder`.
- **Root Cause:** Job cards were built as a lightweight stage tracker before commercial/inventory wiring was completed.
- **Business Impact:** Workshops cannot itemize parts/labor, deduct stock, issue formal quotes/invoices from a job card, or settle balances with thermal/eTIMS receipts via Service POS.
- **Recommended Solution:** Keep `ServiceBooking` (schedule/deposit), `ServiceJobCard` (workshop execution), `ServiceJobCardLineItem` (parts/labor), `Quotation` (formal customer quote), `CustomerOrder`/`Invoice`/`Payment` (financial ledger), and `Service POS` (checkout) as distinct, linked records—wired via shared service functions rather than duplicating payment/inventory engines.
- **Existing Infrastructure to Reuse:** `Quotation` (`jobCardId`, `CONVERT_TO_INVOICE`), `executeStockMutation`, `createOrder`, `processOrderPayment`, `syncAuthoritativePayment`, `AdminPOSClient`.
- **Acceptance Criteria:** Job card line items roll up into `Quotation` and `Service POS` balance checkout; parts deduct `InventoryItem` atomically; `collectBalance` creates an authoritative `Payment`/`CustomerOrder`.
- **Proposed Test Coverage:** Integration test: `JobCard -> LineItems -> Quotation -> Customer Approval -> Stock Deduction -> POS Balance Payment`.

### Finding ARCH-02 — Split Customer (`Client` vs `Consumer`) and Leave (`LeaveRequest` vs `StaffLeave`) Models
- **Category:** Data Ownership | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Current Behavior:** `Quotation` and `Invoice` support both `clientId` and `consumerId`, while `ServiceBooking`, `CustomerOrder`, and `ServiceJobCard` only reference `consumerId` (or raw `customerName`/`customerPhone`). Separately, `/api/admin/leave` writes `LeaveRequest` while `availabilityEngine.ts` reads `StaffLeave`.
- **Evidence:** `prisma/schema.prisma:3170-3212` (`Client`), `4429-4500` (`Consumer`), `8737-8874` (`Invoice`/`Quotation`), `10926-10947` (`StaffLeave`); `app/api/admin/leave/route.ts:22,50`; `lib/services/availabilityEngine.ts:210`.
- **Root Cause:** Legacy B2B/clinic models (`Client`, `LeaveRequest`, `Appointment`) coexist alongside newer commerce/service models (`Consumer`, `StaffLeave`, `ServiceBooking`).
- **Business Impact:** Approved staff leave does not block booking slots; staff deletion (`app/api/admin/staff/[id]/route.ts:126,128`) fails on `staffId` vs `userId`; customer history is fragmented across `Client` and `Consumer`.
- **Recommended Solution:** Standardize on `Consumer` as the authoritative service/commerce customer record (auto-linking `Client.userId` -> `Consumer`), and unify `LeaveRequest` and `StaffLeave` reads in `availabilityEngine.ts`.
- **Existing Infrastructure to Reuse:** `Consumer`, `ServiceBooking.consumerId`, `scripts/backfill-service-convergence.ts`.
- **Acceptance Criteria:** Approved leave from `/api/admin/leave` blocks `calculateServiceAvailability`; customer history resolves consistently by `consumerId`.

### Finding ARCH-03 — `marketplaceListings` Lacks a Service Discriminator (`itemType`)
- **Category:** Service Catalogue | **Severity:** Medium–High | **Priority:** P1 | **Confidence:** High
- **Current Behavior:** `marketplaceListings` (`prisma/schema.prisma:3919-4169`) stores retail products, services, properties, and vehicles without an `itemType` column, while a separate `Service` model (`prisma/schema.prisma:7622-7643`) serves health clinics. `app/admin/[slug]/service-pos/page.tsx:165-195` falls back to global cross-tenant listings when a store has 0 listings.
- **Recommended Solution:** Add an explicit service/listing classification (`itemType` or `listingType`) on `marketplaceListings` without duplicating the catalogue, remove the cross-tenant global fallback in `service-pos/page.tsx`, and keep `marketplaceListings` as the single commercial offering referenced by `ServiceBooking` and `ServiceJobCard`.

