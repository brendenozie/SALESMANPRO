# SalesmanPro — Service Job-Card Backend Capability Verification (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Independent code-level verification of `ServiceJobCard` relationships, `ServiceJobCardLineItem` inventory integration, `POST /api/shop/serviceOrders` automatic job-card creation, and `/admin/[slug]/service-pos?jobCardId=...` financial settlement.  
**Status:** Read-only architecture & readiness audit (no source/schema changes applied).

---

## Executive Summary

The backend Prisma schema and API routes contain **foundational identifiers and partial hooks** for linking job cards to bookings, orders, services, staff, inventory, quotations, and POS settlement. However, **none of the four end-to-end operational loops are complete**:
1. **Schema vs. UI Disconnect:** `POST /api/services/jobcards` accepts `bookingId`, `orderId`, `marketplaceListingId`, and `assignedStaffId`, but `app/admin/[slug]/job-cards/page.tsx` never collects or sends them.
2. **Non-Atomic Inventory Mutations:** `ADD_LINE_ITEM` / `REMOVE_LINE_ITEM` call `executeStockMutation` in a separate `$transaction` before writing `ServiceJobCardLineItem`, lack idempotency keys, mismatch fractional quantities (`Math.floor`), and do not restore parts on `CANCELLED`.
3. **Out-of-Transaction Service Order Bridge:** `POST /api/shop/serviceOrders` creates `ServiceBooking` and `ServiceJobCard` outside `createOrder`'s `$transaction`, ignores `profile.requiresJobCard` on non-POS orders unless `createJobCard: true`, and has no uniqueness guard preventing duplicate job cards per `bookingId` or `orderId`.
4. **Disconnected Service POS Settlement:** `/admin/[slug]/service-pos/page.tsx` injects a synthetic product for `balanceDue` when `?jobCardId=` is present, but `AdminPOSClient.tsx` never sends `jobCardId` to `POST /api/shop/serviceOrders`, never updates the existing `ServiceJobCard` or `ServiceBooking`, and instead creates a new `ServiceBooking` (and potentially a duplicate job card).

---

## Verified Findings

### `JC-BC-01` — `ServiceJobCard` Relationships Are Partially Enforced & Unconsumed by UI
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `prisma/schema.prisma:14890-14953`, `app/api/services/jobcards/route.ts:37-214`, and `app/admin/[slug]/job-cards/page.tsx:63-303`.
- **Current Behavior:**
  - `ServiceJobCard` defines `companyId` (required, `onDelete: Cascade`), `bookingId` (`ServiceBooking?`, `SetNull`), `orderId` (`CustomerOrder?`, `SetNull`), `marketplaceListingId` (`marketplaceListings?`, `SetNull`), `assignedStaffId` (`StaffProfile?`, `SetNull`), `customerName`, `customerPhone`, `lineItems`, and `quotations`.
  - `@@unique([companyId, jobNumber])` and indexes on `[jobNumber]`, `[companyId, stage]`, `[companyId, vertical]`, `[bookingId]`, `[assignedStaffId]` exist, but there is **no** `@@index([orderId])` and **no** uniqueness constraint on `bookingId` or `orderId`.
  - `POST /api/services/jobcards` validates tenant ownership for `assignedStaffId` (`L148-156`) and `bookingId` (`L159-167`), but does **not** validate tenant ownership for `orderId` or `marketplaceListingId` (`L184-185`).
  - `app/admin/[slug]/job-cards/page.tsx` (`handleCreate`, `L130-162`) never sends `bookingId`, `orderId`, `marketplaceListingId`, or `assignedStaffId`, and never renders `orderId`, `marketplaceListing`, or `assignedStaff` from `GET /api/services/jobcards`.
- **Root Cause:** Schema and API evolved ahead of the `/job-cards` UI, and tenant validation on optional foreign keys (`orderId`, `marketplaceListingId`) was omitted.
- **Business Impact:** Staff cannot link walk-in or existing bookings/orders/services/technicians from the job-card screen; cross-tenant IDs could be attached to `orderId`/`marketplaceListingId` via crafted `POST` payloads.
- **Recommendation:** Validate `orderId` and `marketplaceListingId` against `companyId` in `POST /api/services/jobcards`, add `@@index([orderId])`, and expose Customer, Booking/Service, and Staff selectors in the intake workflow.
- **Existing Infrastructure to Reuse:** `ServiceJobCard` schema relations, `withApiHandler` tenant context, `POSCustomerSelector`.
- **Compatibility Risks:** Low; additive validation and UI wiring preserve existing `POST` payload compatibility.
- **Acceptance Criteria:**
  - `POST /api/services/jobcards` rejects cross-tenant `orderId` or `marketplaceListingId` with `404`.
  - `/admin/[slug]/job-cards` displays linked booking, service, and assigned staff when present.

---

### `JC-BC-02` — `ServiceJobCardLineItem` Stock Mutation Lacks Atomicity, Idempotency & Cancellation Rollback
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/services/jobcards/route.ts:290-359, 453-550` and `lib/inventory/inventory-service.ts:636-844`.
- **Current Behavior:**
  - `ADD_LINE_ITEM` (`route.ts:290-328`) calls `executeStockMutation` (`lib/inventory/inventory-service.ts:660-844`) in its own `prisma.$transaction`, and *afterward* calls `prisma.serviceJobCardLineItem.create` (`L314`) and `recalculateJobCardTotals` (`L326`).
  - `REMOVE_LINE_ITEM` (`route.ts:330-359`) likewise calls `executeStockMutation` before `serviceJobCardLineItem.delete`.
  - Neither action passes or checks an `idempotencyKey` (`executeStockMutation` only logs `idempotencyKey` to `InventoryLog.details` without deduplicating).
  - `ADD_LINE_ITEM` accepts fractional `quantity >= 0.01`, while `executeStockMutation` truncates with `Math.floor(Number(quantityDelta))` (`L725`), causing `0.5` qty to deduct `1` unit.
  - `ADD_LINE_ITEM` trusts client `body.unitCost` instead of looking up `Product.sellingPrice` / `finalPrice`.
  - Transitioning a job card to `CANCELLED` (`route.ts:453-550`) performs **no** stock restoration for consumed `PART` line items.
- **Root Cause:** Stock mutation and line-item persistence were wired as two independent database calls rather than one atomic workflow with explicit reservation/issue/return semantics.
- **Business Impact:** Partial failures leave stock deducted with no line item (or vice versa); double-clicks double-deduct stock; cancelled jobs leak inventory permanently.
- **Recommendation:** Wrap `executeStockMutation` (supporting an optional external `tx` client), line-item write, and total recalculation in one `$transaction`; enforce integer quantities for inventory-backed `PART` items (or disallow `Math.floor` mismatch); derive authoritative pricing from `Product`; add idempotency protection; restore `PART` quantities on `CANCELLED` (via `InventoryLog` deduplication similar to `restoreOrderInventoryOnCancellation`).
- **Existing Infrastructure to Reuse:** `executeStockMutation` and `restoreOrderInventoryOnCancellation` pattern in `lib/inventory/inventory-service.ts`.
- **Compatibility Risks:** Medium; requires passing Prisma `tx` into `executeStockMutation` while preserving its standalone default behavior.
- **Acceptance Criteria:**
  - Failed `serviceJobCardLineItem.create` leaves `InventoryItem.quantity` and `Product.quantity` unchanged.
  - Retrying `ADD_LINE_ITEM` with the same `idempotencyKey` does not deduct stock twice.
  - Cancelling a job card with `PART` items restores stock exactly once.

---

### `JC-BC-03` — `POST /api/shop/serviceOrders` Bridge Runs Outside `$transaction` & Allows Duplicate Job Cards
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/shop/serviceOrders/route.ts:194-351` and `lib/services/serviceLifecycle.ts:278-420`.
- **Current Behavior:**
  - `createOrder` (`L194-225`) commits `CustomerOrder` in its own `$transaction`.
  - Lines `262-328` run `createAuthoritativeServiceBooking` (in its own `withSlotLock` + `$transaction`) and then `prisma.serviceJobCard.create` **outside** any shared transaction.
  - If booking or job-card creation throws, `catch (bkErr)` (`L325-328`) returns HTTP `201` with `bookingWarning` and `serviceJobCard: null`.
  - Automatic job-card creation (`L296`) only triggers if `incoming.createJobCard === true || (isPos && profile.requiresJobCard)` — website/online orders for `AUTOMOTIVE_REPAIR` or `DRYCLEANING_LAUNDRY` do **not** auto-create a job card unless `createJobCard: true` is passed.
  - Neither `serviceOrders/route.ts` nor `POST /api/services/jobcards` checks whether a `ServiceJobCard` already exists for `orderId` or `bookingId`.
- **Root Cause:** Operational bridge was appended after `centralizedCreateOrder` with best-effort error swallowing.
- **Business Impact:** Paid service orders can exist without a booking or job card; a single booking/order can accumulate duplicate job cards if created manually afterward.
- **Recommendation:** Check for an existing `ServiceJobCard` by `bookingId` or `orderId` before creating a new one (or offer "Open Existing Job Card"); surface bridge failures clearly or provide a repair/reconciliation action; align `requiresJobCard` auto-creation rules across POS and online service orders.
- **Existing Infrastructure to Reuse:** `createAuthoritativeServiceBooking` (`lib/services/serviceLifecycle.ts`) and `getVerticalProfile` (`lib/services/verticalProfiles.ts`).
- **Compatibility Risks:** Low; adding duplicate-check before `serviceJobCard.create` is backwards-compatible.
- **Acceptance Criteria:**
  - Retrying or manually linking an already-bridged `bookingId`/`orderId` returns/opens the existing `ServiceJobCard` instead of creating a duplicate.

---

### `JC-BC-04` — Service POS `?jobCardId=` Handoff Does Not Settle or Close the Existing Job Card
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/service-pos/page.tsx:202-233`, `app/admin/[slug]/service-pos/AdminPOSClient.tsx:693-869`, and `app/api/shop/serviceOrders/route.ts:262-324`.
- **Current Behavior:**
  - `service-pos/page.tsx:203-228` computes `balanceDue = Math.max(0, Number(jc.finalAmount || 0) - depositPaid)` (where `depositPaid` only inspects `jc.booking?.depositPaid ? jc.booking.depositAmount : 0`, ignoring any prior `Payment` / `Invoice` / `CustomerOrder` records) and prepends a synthetic item `{ id: jc.id, name: "Job #...", sellingPrice: balanceDue, categoryId: "job-card-settlement" }`.
  - `jobCardId` is **not** passed to `<AdminPOSClient />` (`L236-246`).
  - `AdminPOSClient.tsx` does not auto-add the item to cart, sends `listingId: item.id` (which is a `ServiceJobCard` ID, not a `marketplaceListings` ID) to `POST /api/shop/serviceOrders`, and does **not** send `jobCardId`.
  - `serviceOrders/route.ts` never updates the existing `ServiceJobCard` (`stage`, `orderId`) or `ServiceBooking` (`paymentStatus`, `depositPaid`), and instead attempts to create a *new* `ServiceBooking` (and potentially a *new* `ServiceJobCard`).
  - Zero duplicate-payment guard exists when `balanceDue === 0` or `jc.stage === "COMPLETED"`.
- **Root Cause:** Deep link was implemented only as a catalog-list injection in the Server Component without wiring settlement semantics through `AdminPOSClient` and `serviceOrders/route.ts`.
- **Business Impact:** Settling a job card in POS does **not** mark the job card `COMPLETED`/paid, creates orphan/duplicate bookings, prints a generic receipt with no job reference, and allows double-charging the same job card.
- **Recommendation:** Pass `jobCardSettlement` metadata (`jobCardId`, `jobNumber`, `customer`, `balanceDue`, `depositPaid`, `quotationId`) into `AdminPOSClient`, auto-load it into the POS cart, send `jobCardId` in `POST /api/shop/serviceOrders`, and inside an authoritative settlement transaction: verify `balanceDue > 0`, convert any accepted `Quotation` to `Invoice` (or create/link `Invoice` + `Payment` + `CustomerOrder`), update `ServiceJobCard.orderId` & `stage = "COMPLETED"` (or `PAID` status), and prevent duplicate settlement.
- **Existing Infrastructure to Reuse:** `AdminPOSClient`, `POST /api/shop/serviceOrders`, `CONVERT_TO_INVOICE` (`app/api/admin/quotations/[id]/route.ts`), `PosMpesaTransaction` (`lib/pos/mpesaService.ts`).
- **Compatibility Risks:** Medium; `serviceOrders/route.ts` must branch cleanly between "new service order" and "existing `jobCardId` settlement" so it doesn't spawn a second `ServiceBooking`.
- **Acceptance Criteria:**
  - Opening `/admin/[slug]/service-pos?jobCardId=...` auto-loads the customer and exact `balanceDue` into the cart.
  - Completing Cash or M-Pesa payment links `CustomerOrder` + `Invoice` + `Payment` to the existing `ServiceJobCard`, marks it `COMPLETED`, and blocks a second settlement for `balanceDue === 0`.

