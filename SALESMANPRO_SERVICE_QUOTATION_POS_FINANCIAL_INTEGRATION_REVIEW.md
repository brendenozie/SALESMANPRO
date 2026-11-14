# SalesmanPro — Service Quotation, Tracking & POS Financial Integration Review (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Evaluation of `Quotation`, `QuotationItem`, `Invoice`, `PosMpesaTransaction`, `lib/services/trackingToken.ts`, `app/api/services/bookings/public/route.ts`, `app/api/admin/quotations/[id]/route.ts`, `app/api/admin/invoices/[id]/route.ts`, and `/admin/[slug]/service-pos` financial settlement.  
**Status:** Read-only architecture & readiness audit.

---

## Executive Summary

SalesmanPro has strong standalone building blocks (`Quotation` -> `CONVERT_TO_INVOICE` `$transaction`, `PosMpesaTransaction` MongoDB persistence, and `ServiceBookingTracker`), **but the end-to-end commercial loop has critical gaps**:
1. **Service POS `?jobCardId=`** does not pass `jobCardId` into `AdminPOSClient` or `serviceOrders/route.ts`, does not close the existing `ServiceJobCard`, and has no duplicate-settlement guard (`JC-BC-04`).
2. **`Quotation` lacks versioning/locking:** `PATCH /api/admin/quotations/[id]` mutates items in place after `SENT`, and `REJECT_QUOTE` in `bookings/public/route.ts` bulk-rejects all `DRAFT`/`SENT` quotations on a job card without pinning a specific `quotationId`/version.
3. **`buildSignedTrackingToken`** in `lib/services/trackingToken.ts` is deterministic per `(companyId, reference)` with **no expiry, no revocation (`ServiceJobCard.trackingTokenHash` is unused), and a hardcoded fallback secret**.

---

## Verified Findings

### `JC-FIN-01` — Service POS Settlement Must Be Authoritative & Idempotent per `jobCardId`
- **Priority:** P0 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/service-pos/page.tsx:202-233`, `AdminPOSClient.tsx:693-869`, and `app/api/shop/serviceOrders/route.ts:262-324`.
- **Current Behavior:** `service-pos/page.tsx` computes `balanceDue = Math.max(0, Number(jc.finalAmount || 0) - depositPaid)` using only `jc.booking?.depositPaid`, injects a synthetic product with `id: jc.id`, and does not pass `jobCardId` to `AdminPOSClient`. Checkout creates a new `ServiceBooking` instead of settling the existing `ServiceJobCard`.
- **Root Cause:** `AdminPOSClient` and `POST /api/shop/serviceOrders` were never updated to handle `jobCardId` settlement mode.
- **Business Impact:** Double-charging risk, orphan bookings, unclosed job cards, and receipts lacking job/deposit/balance details.
- **Recommendation:**
  - Keep **Service POS as the single financial settlement desk** (do not build a separate payment engine).
  - Compute authoritative `outstandingBalance` from:
    1. Accepted `Quotation.totalAmount` (or `ServiceJobCard.finalAmount` if no quotation), minus
    2. `booking.depositPaid ? booking.depositAmount : 0`, minus
    3. Any prior `Payment` / `Invoice.amountPaid` linked to `jobCard.orderId` or `quotation.convertedInvoiceId`.
  - Pass `jobCardSettlement` into `AdminPOSClient`, auto-add to cart, send `jobCardId` to `POST /api/shop/serviceOrders`, and inside one settlement flow:
    - Reject if `outstandingBalance <= 0` or `jobCard.stage === "COMPLETED"` (prevent duplicate settlement).
    - Convert any `ACCEPTED` `Quotation` to `Invoice` (`CONVERT_TO_INVOICE` logic) or create `Invoice` + `Payment` + `CustomerOrder`.
    - Update `ServiceJobCard` (`orderId`, `stage = "COMPLETED"`, `actualCompletedDate`, `auditHistory`) and `ServiceBooking` (`paymentStatus = "COMPLETED"`).
    - Print `jobNumber`, `depositPaid`, and `balanceSettled` on the POS receipt.
- **Existing Infrastructure to Reuse:** `AdminPOSClient`, `POST /api/shop/serviceOrders`, `PosMpesaTransaction` (`lib/pos/mpesaService.ts`), `CONVERT_TO_INVOICE` (`app/api/admin/quotations/[id]/route.ts:70-142`).
- **Compatibility Risks:** Medium; requires clean branching in `serviceOrders/route.ts` when `jobCardId` is supplied.
- **Acceptance Criteria:** Settling a job card in Service POS creates `CustomerOrder` + `Invoice` + `Payment`, closes `ServiceJobCard` to `COMPLETED`, and blocks repeat settlement.

---

### `JC-FIN-02` — `Quotation` Lacks Itemized Sync from Job Card, Versioning & Post-Send Lock
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `prisma/schema.prisma:8837-8895`, `app/api/services/jobcards/route.ts:361-451`, `app/api/admin/quotations/[id]/route.ts:144-220`, and `app/api/services/bookings/public/route.ts:409-443`.
- **Current Behavior:**
  - `CREATE_QUOTATION` in `jobcards/route.ts` builds `QuotationItem`s from `existing.lineItems` (or a single summary item), sets `status: "SENT"`, and moves `ServiceJobCard.stage` to `AWAITING_APPROVAL`.
  - `Quotation` has **no `version` field** (`prisma/schema.prisma:8837-8876`). `PATCH /api/admin/quotations/[id]` can mutate items in-place even after `SENT` or `ACCEPTED`.
  - `REJECT_QUOTE` in `bookings/public/route.ts:409-443` bulk-updates `status: "REJECTED"` on all `DRAFT`/`SENT` quotations for `jobCardId` without verifying which `quotationId` the customer reviewed, and immediately moves `ServiceJobCard.stage` to `"CANCELLED"`.
- **Root Cause:** Quotation revisioning was not modeled; rejection assumed single-shot cancellation rather than revision.
- **Business Impact:** Customers could approve/reject a different quotation version than the one they viewed; rejecting a quote cancels the entire job card instead of allowing a revised quote.
- **Recommendation:**
  - Add `version Int @default(1)` (or `parentQuotationId`) to `Quotation`, lock `SENT`/`ACCEPTED`/`CONVERTED` quotations from in-place item edits, and create a new `version + 1` quotation on revision (superseding prior `SENT` ones).
  - Pin customer `APPROVE_QUOTE` and `REJECT_QUOTE` actions to the exact `quotationId` (and `version`) shown in `ServiceBookingTracker`.
  - On `REJECT_QUOTE`, mark that `Quotation` `REJECTED` and move `ServiceJobCard.stage` back to `DIAGNOSING` / `ESTIMATED` (or `CANCELLED` only if customer explicitly chooses to cancel), **never** marking the job paid or completed on approval.
- **Existing Infrastructure to Reuse:** `Quotation`, `QuotationItem`, `CONVERT_TO_INVOICE` (`app/api/admin/quotations/[id]/route.ts`).
- **Compatibility Risks:** Low; optional `quotationId` in `APPROVE_QUOTE`/`REJECT_QUOTE` with fallback for legacy clients.
- **Acceptance Criteria:** Editing an already-sent quote creates v2; customer approval/rejection records exact `quotationId` in `auditHistory` and never auto-marks the job paid.

---

### `JC-FIN-03` — Tracking Token Lacks Expiry, Revocation & Hardened Secret Policy
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `lib/services/trackingToken.ts:3-61`, `prisma/schema.prisma:14905`, and `app/api/services/bookings/public/route.ts:45-87`.
- **Current Behavior:**
  - `buildSignedTrackingToken` creates a deterministic HMAC-SHA256 (144-bit truncated MAC) over `companyId:reference` with **no `exp` timestamp**, **no revocation** (`ServiceJobCard.trackingTokenHash` is unused), and a **hardcoded fallback secret** `"salesmanpro-service-tracking-secret"` if env vars are unset.
  - Note also that `app/api/services/tracking/route.ts` does not exist; public tracking is served by `app/api/services/bookings/public/route.ts`.
- **Root Cause:** Stateless deterministic token was chosen for convenience without expiry/revocation metadata.
- **Business Impact:** Anyone who ever sees a tracking URL retains permanent access to that job card's public tracking/approval actions, and if `NEXTAUTH_SECRET`/`JWT_SECRET` are unset in an environment, tokens use a known fallback string.
- **Recommendation:** Include an `issuedAt` / `exp` claim (or random nonce hashed into `ServiceJobCard.trackingTokenHash` for revocation), fail closed in production if `NEXTAUTH_SECRET` and `JWT_SECRET` are both missing, and scope quote approval actions to an active `SENT` `quotationId`.
- **Existing Infrastructure to Reuse:** `lib/services/trackingToken.ts`, `ServiceJobCard.trackingTokenHash` (`prisma/schema.prisma:14905`).
- **Compatibility Risks:** Medium; include a short grace/migration window if existing links are in flight.
- **Acceptance Criteria:** Expired or revoked tokens return `401`/`403`; tampered tokens fail `timingSafeEqual`.

