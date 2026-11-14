# SalesmanPro — Service Job-Card Implementation Acceptance Criteria (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** 20 end-to-end acceptance scenarios distinguishing mocked unit tests from live MongoDB / API integration tests and browser E2E checks.  
**Status:** Read-only verification specification.

---

## Current Test Coverage Baseline
- **`tests/service-management.test.ts` (Mocked Prisma, 11 tests):** Covers `availabilityEngine`, `SlotConflictError`, `idempotencyKey` on `createAuthoritativeServiceBooking`, `transitionServiceBookingStatus`, Ghuba flags, WhatsApp booking lifecycle, `verticalProfiles`, `trackingToken`, and `GHUBA` channel preservation.
- **`tests/service-operations-integration.test.ts` (Live MongoDB, 4 tests):** Covers live `$transaction` slot locking, direct `executeStockMutation` deduction/restock, direct `Quotation` -> `Invoice` `$transaction`, and `PosMpesaTransaction` status transition.
- **Uncovered:** Route handlers (`app/api/services/jobcards/route.ts`, `app/api/shop/serviceOrders/route.ts`, `app/api/services/bookings/public/route.ts`), `lib/services/jobCardNotifier.ts`, Service POS `jobCardId` settlement, and `/admin/[slug]/job-cards` UI.

---

## 20 Required Acceptance Scenarios

| # | Scenario | Expected DB Relationships | Expected API & Financial/Inventory Behavior | Expected UI Behavior | Test Layer |
| :- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Existing customer with existing booking** | `ServiceJobCard` links `bookingId`, `consumerId`, `marketplaceListingId`, `assignedStaffId` | `POST /api/services/jobcards` checks no active job exists for `bookingId`; returns existing or creates 1 | Path A search shows booking; clicking opens/creates linked job card | Live API + E2E |
| 2 | **New customer with walk-in repair** | `User` + `Client` + `Consumer` created; `ServiceJobCard` has `consumerId`, `bookingId: null` | `POST /api/pos/customers` normalizes phone (`254...`); `POST /api/services/jobcards` creates `AUTO-...` | `POSCustomerSelector` creates customer once; Path B creates job without fake booking | Live API + E2E |
| 3 | **Existing customer with walk-in laundry** | `ServiceJobCard` links existing `consumerId`, `vertical: DRYCLEANING_LAUNDRY` | Validates `pieceCount` & `DRYCLEANING_LAUNDRY` `allowedJobStages` | Vertical intake fields render garment count & stains; ticket opens in `INTAKE` | Live API + E2E |
| 4 | **Service order auto-creates job card** | `CustomerOrder` -> `ServiceBooking` -> `ServiceJobCard` (`orderId`, `bookingId`, `consumerId`) | `POST /api/shop/serviceOrders` with POS + `requiresJobCard` creates linked job once | Job appears immediately on `/admin/[slug]/job-cards` | Live API |
| 5 | **Job card manually linked to booking** | `ServiceJobCard.bookingId` -> `ServiceBooking.id` | Attempting to create a 2nd card for same `bookingId` returns/opens existing card (unless multi-job override) | Duplicate creation prevented cleanly | Live API |
| 6 | **Staff assignment & reassignment** | `ServiceJobCard.assignedStaffId` -> active `StaffProfile.id` | Validates `employmentStatus: "ACTIVE"`; logs `fromStaffId`/`toStaffId` in `auditHistory` | Staff dropdown shows active techs + workload + leave warning | Live API + E2E |
| 7 | **Add inventory-backed part** | `ServiceJobCardLineItem` (`itemType: PART`, `productId`) + `InventoryLog` | Single `$transaction`: deducts `InventoryItem.quantity` & `Product.quantity`, updates `finalAmount` | Product picker shows SKU, location, available qty, unit price | Live DB + API |
| 8 | **Remove part & restore stock** | `ServiceJobCardLineItem` deleted + `InventoryLog` (`RESTOCK`) | Single `$transaction`: restores `InventoryItem.quantity` & `Product.quantity`, recalculates `finalAmount` | Line item disappears; stock count increments immediately | Live DB + API |
| 9 | **Failed inventory mutation** | Zero partial writes | Insufficient stock throws `400`; failed line-item write rolls back stock mutation | Error banner shown; stock and line items unchanged | Live DB + API |
| 10 | **Duplicate line-item request** | Single `ServiceJobCardLineItem` | Repeated `ADD_LINE_ITEM` with same `idempotencyKey` returns existing item without 2nd deduction | Double-click does not double-deduct stock | Live API |
| 11 | **Estimate converted into quotation** | `Quotation` (`jobCardId`, `version: 1`, `status: SENT`) + `QuotationItem[]` | Copies itemized `ServiceJobCardLineItem`s; moves job to `AWAITING_APPROVAL`; triggers `notifyCustomerJobCardStage` | Quote modal/drawer creates itemized quote and tracking link | Live API + E2E |
| 12 | **Customer rejects quotation** | `Quotation.status = REJECTED` (pinned `quotationId`) | `REJECT_QUOTE` rejects specific `quotationId`, sets `isApprovedByCustomer: false`, moves to `DIAGNOSING`/`ESTIMATED` (or `CANCELLED` if requested) | Tracker confirms rejection; job remains editable for revised quote | Live API + E2E |
| 13 | **Customer approves revised quotation** | `Quotation` v2 (`status: ACCEPTED`), v1 superseded | `APPROVE_QUOTE` verifies pinned `quotationId` & `version`, updates `isApprovedByCustomer: true`, **never** marks job paid | Tracker shows v2 itemized quote & Approved badge | Live API + E2E |
| 14 | **Partial deposit** | `ServiceBooking.depositPaid = true`, `depositAmount > 0` | `balanceDue = authoritativeTotal - depositPaid - priorPayments` | Service POS preloads exact remaining balance, not full total | Live API + E2E |
| 15 | **POS balance settlement** | `CustomerOrder` + `Invoice` (`CONVERT_TO_INVOICE`) + `Payment`; `ServiceJobCard.stage = COMPLETED`, `orderId` | `POST /api/shop/serviceOrders` with `jobCardId` settles existing job (no new `ServiceBooking` created) | `/service-pos?jobCardId=...` auto-loads cart, prints receipt with `jobNumber` & balance | Live API + E2E |
| 16 | **Duplicate payment callback** | Single `PosMpesaTransaction` (`COMPLETED`), single `Payment` | Replayed Daraja callback or repeat settlement for `balanceDue === 0` is rejected/idempotent | Second settlement attempt blocked in UI & API | Live DB + API |
| 17 | **Job completion with unpaid balance** | `ServiceJobCard.stage = COMPLETED` (if override allowed) or blocked | Policy check: warn/require manager override or POS settlement before `COMPLETED` when `balanceDue > 0` | Clear "Unpaid Balance" badge & "Settle in POS" CTA | Unit + API |
| 18 | **Cancellation & refund** | `ServiceJobCard.stage = CANCELLED`; `PART` stock restored | Cancelling job restores all `PART` line items once via `executeStockMutation` (`RESTOCK`); deposit refund tracked | Stock restored; job locked in `CANCELLED` | Live DB + API |
| 19 | **Cross-tenant access attempt** | No cross-tenant reads/writes | Tenant B user accessing Tenant A `jobCardId`, `orderId`, `marketplaceListingId`, `productId`, or `assignedStaffId` gets `403`/`404` | Unauthorized error returned | Live API |
| 20 | **Customer tracking & secure approval** | `ServiceJobCard.trackingTokenHash` / signed `exp` token | Tampered, expired, or revoked `?token=` fails `401`/`403`; valid token scopes strictly to `(companyId, jobNumber)` | `/trackorder?token=...` works without phone in URL | Unit + Live API |

