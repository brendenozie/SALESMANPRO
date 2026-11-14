# SalesmanPro — Service Inventory & Line-Item Integration Review (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Evaluation of `Product`, `InventoryItem`, `InventoryLog`, `ServiceJobCardLineItem`, `executeStockMutation` (`lib/inventory/inventory-service.ts`), and `ADD_LINE_ITEM` / `REMOVE_LINE_ITEM` (`app/api/services/jobcards/route.ts`).  
**Status:** Read-only architecture & readiness audit.

---

## Executive Summary

- **Authoritative Stock Model:** `InventoryItem.quantity` (`prisma/schema.prisma:3698-3717`, unique per `[productId, companyId]`) is authoritative; `Product.quantity` and `Product.isAvailable` are kept synchronized as mirrors by `executeStockMutation` and `fetchCompanyInventoryProducts` (`lib/inventory/inventory-service.ts:531-574, 747-777`).
- **Warehouse / Location:** Not modeled relationally (`InventoryItem` has `@@unique([productId, companyId])`). `warehouseName` / `locationId` in `StockMutationInput` are only serialized into `InventoryLog.details` JSON metadata (`||META:...`).
- **Critical Integration Gap:** While `PATCH /api/services/jobcards` calls `executeStockMutation`, it currently suffers from **non-atomic transactions**, **missing idempotency**, **fractional quantity truncation**, **missing cancellation restock**, **client-trusted pricing**, and **no product picker in the UI**.

---

## Verified Findings

### `JC-INV-01` — Stock Mutation and Line-Item Persistence Do Not Share a Transaction
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/services/jobcards/route.ts:301-358` and `lib/inventory/inventory-service.ts:693-840`.
- **Current Behavior:** `executeStockMutation` runs its own `prisma.$transaction`, commits, and only then does `jobcards/route.ts` execute `prisma.serviceJobCardLineItem.create` (or `delete`) and `recalculateJobCardTotals`.
- **Root Cause:** `executeStockMutation` does not accept an external Prisma transaction client `tx`.
- **Business Impact:** If `serviceJobCardLineItem.create` fails or times out, stock is permanently deducted without a matching job-card line item (or restored without deleting the line item).
- **Recommendation:** Allow `executeStockMutation` to accept an optional `tx?: Prisma.TransactionClient` and execute the stock mutation, `ServiceJobCardLineItem` write, and `recalculateJobCardTotals` inside one `prisma.$transaction`.
- **Existing Infrastructure to Reuse:** `executeStockMutation` in `lib/inventory/inventory-service.ts:660-844`.
- **Compatibility Risks:** Low; default `tx` remains `prisma.$transaction` when omitted.
- **Acceptance Criteria:** Simulated failure in line-item write rolls back `InventoryItem.quantity`, `Product.quantity`, and `InventoryLog`.

---

### `JC-INV-02` — Missing Idempotency on `ADD_LINE_ITEM` / `REMOVE_LINE_ITEM` & Fractional Quantity Mismatch
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/services/jobcards/route.ts:293, 301-312` and `lib/inventory/inventory-service.ts:649, 725, 801`.
- **Current Behavior:**
  - Neither `ADD_LINE_ITEM` nor `REMOVE_LINE_ITEM` checks or passes an `idempotencyKey`. `executeStockMutation` only logs `idempotencyKey` into `InventoryLog.details` without deduplicating.
  - `ADD_LINE_ITEM` accepts `quantity >= 0.01`, whereas `executeStockMutation` applies `Math.floor(Number(quantityDelta))` (`L725`), so `quantity: 0.5` stores `0.5` on the line item while deducting `1` unit from stock.
- **Root Cause:** Missing request-level deduplication and integer/float mismatch between `ServiceJobCardLineItem.quantity` (`Float`) and `InventoryItem.quantity` (`Int`).
- **Business Impact:** Double-clicks or network retries double-deduct stock; fractional `PART` quantities corrupt stock counts.
- **Recommendation:** Require positive integer quantities for inventory-backed `PART` items (`Number.isInteger(qty) && qty >= 1`) and enforce idempotency (deduplicating via `idempotencyKey` in `InventoryLog` or `ServiceJobCardLineItem`).
- **Existing Infrastructure to Reuse:** `InventoryLog` deduplication pattern in `restoreOrderInventoryOnCancellation` (`lib/inventory/inventory-service.ts:899-906`).
- **Compatibility Risks:** Low; non-inventory `LABOR` / `FEE` items can continue to use decimal hours/quantities.
- **Acceptance Criteria:** Duplicate `ADD_LINE_ITEM` with the same `idempotencyKey` returns the existing line item with zero extra stock deduction; `PART` fractional qty `0.5` is rejected with `400`.

---

### `JC-INV-03` — Job Cancellation (`CANCELLED`) Does Not Restore Consumed Parts
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/services/jobcards/route.ts:453-550`.
- **Current Behavior:** Moving a job card to `stage: "CANCELLED"` updates `ServiceJobCard.stage` and `auditHistory`, but does not inspect `lineItems` or restore stock for `PART` items with `productId`.
- **Root Cause:** Cancellation handler only updates stage without inventory reversal.
- **Business Impact:** Cancelling a repair job permanently loses deducted spare parts from inventory.
- **Recommendation:** On transition to `CANCELLED`, iterate `existing.lineItems` where `itemType === "PART" && productId` inside a `$transaction` and call `executeStockMutation` (`RESTOCK`, positive `quantityDelta`, `referenceId: existing.id`, `referenceType: "SERVICE_JOB_CARD_CANCEL"`, guarded by `InventoryLog` check to prevent double-restock).
- **Existing Infrastructure to Reuse:** `executeStockMutation` + `restoreOrderInventoryOnCancellation` pattern (`lib/inventory/inventory-service.ts`).
- **Compatibility Risks:** Low.
- **Acceptance Criteria:** Cancelling a job card with deducted `PART` items restores `InventoryItem.quantity` and `Product.quantity` exactly once.

---

### `JC-INV-04` — `ADD_LINE_ITEM` Trusts Client `unitCost` & UI Lacks Inventory Product Picker
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/services/jobcards/route.ts:294, 321-322` and `app/admin/[slug]/job-cards/page.tsx:74-79, 225-252, 709-752`.
- **Current Behavior:** `ADD_LINE_ITEM` uses `body.unitCost` directly without reading `Product.finalPrice` / `sellingPrice` / `costPrice`. Meanwhile, `app/admin/[slug]/job-cards/page.tsx` has no product selector and never sends `productId`.
- **Root Cause:** UI line-item form was implemented as a manual free-text form.
- **Business Impact:** Staff cannot pick real stock items from the catalog; prices can be mistyped or tampered with; stock is never deducted from the UI.
- **Recommendation:**
  1. Distinguish **Inventory-Backed Part (`PART`)** vs **Manual Charge (`LABOR` / `FEE`)** in the drawer UI.
  2. For `PART`, load tenant products via existing `fetchCompanyInventoryProducts` / `/api/admin/inventory` (or `/api/products`), displaying **Product Name**, **SKU** (if present), **Warehouse/Location** (`Main Warehouse`), **Available Quantity**, **Quantity Required**, **Unit Cost**, **Selling Price**, **Tax**, and **Total**.
  3. On the server (`ADD_LINE_ITEM`), when `productId` is provided, look up `Product` scoped by `companyId` and default `unitCost` from `Product.finalPrice || Product.sellingPrice` (allowing explicit authorized override only if intended).
  4. **Lifecycle Semantics:** Because a job card moves from estimate -> quote -> repair, **recommended lifecycle** is:
     - **Quote / Estimate phase (`INTAKE` / `DIAGNOSING` / `ESTIMATED` / `AWAITING_APPROVAL`):** Either mark line items as `ESTIMATED` (no stock deduction yet) or explicitly label stock deduction as **"Issue Part from Stock"** when work begins (`IN_REPAIR`) — **or** clearly warn staff that adding a `PART` immediately issues/deducts stock and `REMOVE_LINE_ITEM` / `CANCELLED` returns it to stock. Whichever mode is chosen, **make it explicit in the UI** (`Stock Issued` badge) and atomic with `CANCELLED` return.
- **Existing Infrastructure to Reuse:** `fetchCompanyInventoryProducts` (`lib/inventory/inventory-service.ts:531+`) and `executeStockMutation`.
- **Compatibility Risks:** Low.
- **Acceptance Criteria:** Picking an inventory product in the drawer populates price, displays available stock, blocks negative stock, and atomically deducts `InventoryItem.quantity`.

