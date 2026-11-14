# SalesmanPro — Service Job-Card Implementation Roadmap & Final Recommendation (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Synthesis of verified findings, schema evaluation, phased implementation roadmap, and baseline architectural readiness score.  
**Status:** Read-only recommendation awaiting explicit implementation approval.

---

## 1. Readiness Summary: Functional vs. Partial vs. Missing

### Genuinely Functional Today
- Tenant-isolated `GET/POST/PATCH /api/services/jobcards` (`withApiHandler`), `VERTICAL_PROFILES` stage validation, `Quotation` -> `Invoice` atomic `$transaction` (`CONVERT_TO_INVOICE`), `PosMpesaTransaction` persistence, `availabilityEngine.ts` (shifts + `StaffLeave`/`LeaveRequest`), `POSCustomerSelector` + `createPOSCustomer`, and `jobCardNotifier.ts` WhatsApp/SMS dispatch.

### Partially Implemented (Needs Repair)
- `ServiceJobCardLineItem` + `executeStockMutation` (non-atomic separate transactions, no idempotency, `Math.floor` fractional mismatch, no `CANCELLED` restock, trusts client `unitCost`).
- `POST /api/shop/serviceOrders` bridge (runs outside `createOrder`'s `$transaction`, ignores `requiresJobCard` on non-POS orders, lacks duplicate `ServiceJobCard` check).
- Service POS `?jobCardId=` handoff (`AdminPOSClient` does not send `jobCardId`, `serviceOrders` creates a new booking instead of settling/closing the existing `ServiceJobCard`, no duplicate-settlement guard).
- `appointments/page.tsx` (`select: { title: true }` bug on `marketplaceListings` silently drops bookings) & `AdminAppointementsClient.tsx` (`bookingId` vs `id` mismatch).
- `posCustomerService.ts` phone dedup (`.trim()` instead of `normalizePhoneNumber`) and `User.id` vs `Consumer.id` mismatch in POS orders.
- `trackingToken.ts` (deterministic token with no expiry/revocation) and `Quotation` (no `version` field or post-send lock; `REJECT_QUOTE` cancels job instead of supporting revision).

### Missing
- Customer lookup/create (`POSCustomerSelector`), Existing Booking/Order selector (Path A), Service selector, Staff assignment dropdown, and Inventory Product picker (`PART` vs `LABOR`/`FEE`) in `/admin/[slug]/job-cards`.
- Direct `consumerId` on `ServiceJobCard`, server-side pagination & operational queues (`Unassigned`, `Overdue`, `Unpaid`) on `GET /api/services/jobcards`.

---

## 2. Schema Changes Evaluation

Only **three minimal, non-breaking additive schema changes** are needed:
1. `ServiceJobCard.consumerId String? @db.ObjectId` (`-> Consumer`, `@@index([consumerId])`) + `@@index([orderId])` — preserves all existing snapshot-only walk-in records.
2. `Quotation.version Int @default(1)` (and optional `parentQuotationId String? @db.ObjectId`) — enables safe quote revisioning and version-pinned customer approval.
3. No new tables or destructive migrations are required; `InventoryItem`, `Product`, `StaffProfile`, `ServiceBooking`, `CustomerOrder`, `Invoice`, and `PosMpesaTransaction` are reused as-is.

---

## 3. Recommended Phased Implementation Plan (Aligned with Your 6-Phase Sequence)

Yes — **implementing sequentially in 6 focused phases is strongly recommended** over shipping all four UI dropdowns simultaneously, because Phase 1 fixes silent data-loss/settlement bugs that the UI features depend on:

| Phase | Scope | Key Deliverables |
| :--- | :--- | :--- |
| **1. API & Data Contracts** | Prevent silent data loss & broken links | Fix `appointments/page.tsx` (`name` vs `title`) and `AdminAppointementsClient` (`id`); validate `orderId`/`marketplaceListingId` tenant ownership in `jobcards/route.ts`; fix `User.id` vs `Consumer.id` resolution in `serviceOrders`; standardize `normalizePhoneNumber` in `posCustomerService.ts`. |
| **2. Customer Identity & Service/Booking Intake** | Establish reliable relationships before creating jobs | Add `ServiceJobCard.consumerId`; embed `POSCustomerSelector` in `/job-cards` intake; implement **Path A** (link existing `ServiceBooking`/`CustomerOrder`, opening existing job card to prevent duplicates) and **Path B** (walk-in/service intake without forcing fake bookings); filter Service POS by `itemType: "SERVICE"`. |
| **3. Staff Assignment & Job Lifecycle** | Make jobs operationally manageable | Add active `StaffProfile` selector (`employmentStatus: "ACTIVE"`) with workload & leave cues in intake & drawer; log reassignments in `auditHistory`; enforce `COMPLETED`/`CANCELLED` terminal locks in UI. |
| **4. Inventory-Backed Parts & Itemized Charges** | Connect real stock and costing safely | Pass `tx` into `executeStockMutation` for single-`$transaction` atomicity with `ServiceJobCardLineItem`; enforce integer `PART` qty + `idempotencyKey`; restore `PART` stock on `CANCELLED`; add `Product`/`InventoryItem` picker in drawer (`PART` vs `LABOR`/`FEE`). |
| **5. Quotation, Customer Approval & POS Reconciliation** | Complete the commercial lifecycle | Add `Quotation.version` + post-send lock; pin `APPROVE_QUOTE`/`REJECT_QUOTE` to `quotationId`; add `exp`/revocation to `trackingToken.ts`; wire `jobCardId` end-to-end through `AdminPOSClient` -> `serviceOrders` -> `Invoice` + `Payment` + `ServiceJobCard` closure + duplicate-settlement guard. |
| **6. Search, Operational Queues & Dashboard Refinement** | Improve efficiency & usability | Server-side pagination (`GET /api/services/jobcards`), `Unassigned`/`Overdue`/`Unpaid` queue filters, responsive mobile drawer grid, and full mocked + live integration + E2E test suite for all 20 scenarios. |

---

## 4. Unified Convergence Guarantee

Under this architecture, all three intake origins converge onto the **exact same `ServiceJobCard` record and downstream pipeline**:
1. **POS Auto-Created Job (`POST /api/shop/serviceOrders`):** Creates `CustomerOrder` + `ServiceBooking` + `ServiceJobCard` (`bookingId`, `orderId`, `consumerId`, `marketplaceListingId`, `assignedStaffId`).
2. **Website / Ghuba Booking-Linked Job (Path A on `/job-cards`):** Looks up existing `ServiceBooking` (`channel: WEBSITE | GHUBA`), opens existing `ServiceJobCard` if present, or creates one inheriting `bookingId`, `consumerId`, `marketplaceListingId`, `assignedStaffId`, and `depositPaid`.
3. **Manual Walk-In Job (Path B on `/job-cards`):** Resolves/creates `Consumer` via `POSCustomerSelector`, selects service/vertical, and creates `ServiceJobCard` (`consumerId`, `bookingId: null`).

From that point forward, **all three** use the identical `ServiceJobCardLineItem` + `executeStockMutation` engine, `Quotation` + `?token=` approval flow, `jobCardNotifier.ts` alerts, and `/admin/[slug]/service-pos?jobCardId=...` settlement desk.

---

## 5. Baseline Functional & Architectural Score

- **Current Phase 0.2 Baseline Score: `5.5 / 10`**
  - *Schema & Vertical Modeling:* `8 / 10` (comprehensive relations, `VERTICAL_PROFILES`, `PosMpesaTransaction`)
  - *API & Inventory/POS Safety:* `4.5 / 10` (non-atomic stock mutations, `jobCardId` POS settlement gap, `appointments` query bug)
  - *Operational UI Integration (`/job-cards`):* `4 / 10` (missing Customer, Booking/Service, Staff, and Inventory Product selectors; 200-card cap)
- **Projected Post-Phase-6 Score:** `9 / 10` once all 20 acceptance scenarios pass against live MongoDB and browser E2E.

