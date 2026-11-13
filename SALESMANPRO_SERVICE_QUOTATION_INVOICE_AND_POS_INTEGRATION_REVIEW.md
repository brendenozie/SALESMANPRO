# SalesmanPro Service Quotation, Invoice & POS Integration Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `app/api/admin/quotations/route.ts`, `app/api/admin/quotations/[id]/route.ts`, `app/api/admin/invoices/route.ts`, `app/api/admin/invoices/[id]/route.ts`, `app/admin/[slug]/service-pos/AdminPOSClient.tsx`, `app/api/shop/serviceOrders/route.ts`, `lib/payments/syncPayment.ts`, `app/api/pos/mpesa/**`

---

## 1. Quotation, Invoice & Payment Infrastructure Findings

### Finding FIN-01 — `jobcards/route.ts` `collectBalance` Bypasses `CustomerOrder`, `Invoice`, `Payment` & POS
- **Category:** Financial Integrity | **Severity:** Critical | **Priority:** P0 | **Confidence:** High
- **Current Behavior:** Clicking "Collect Balance" on `/job-cards` calls `PATCH /api/services/jobcards` with `{ collectBalance: true }`, which only sets `serviceBooking.depositPaid = true` and `totalAmount` (`app/api/services/jobcards/route.ts:244-252`). It leaves `ServiceBooking.paymentStatus` as `PENDING`, creates no `Payment` or `CustomerOrder`, skips `syncAuthoritativePayment`, and does nothing if `bookingId` is null.
- **Recommended Solution:** Replace the stubbed `collectBalance` mutation with a handoff to **Service POS** (`/admin/[slug]/service-pos?jobCardId=...&bookingId=...`) or `createOrder` + `processOrderPayment` + `syncAuthoritativePayment`, so cash, M-Pesa, thermal receipts, and eTIMS work uniformly without a second payment engine.

### Finding FIN-02 — Unauthenticated `DELETE /api/admin/quotations/[id]` & Unauthenticated `/api/admin/invoices/[id]`
- **Category:** Security | **Severity:** Critical | **Priority:** P0 | **Confidence:** High
- **Evidence:**
  - `app/api/admin/quotations/[id]/route.ts:224-245` (`DELETE`) omits `verifyAuth(req)` and `resolveAuthorizedCompany(...)` (unlike `GET` and `PATCH` in the same file).
  - `app/api/admin/invoices/[id]/route.ts` (`GET`/`PATCH`) lacks `verifyAuth` / `resolveAuthorizedCompany` tenant checks, and `RECORD_PAYMENT` (`L52-89`) writes a raw `prisma.payment` bypassing `syncAuthoritativePayment`.
  - `CONVERT_TO_INVOICE` in `quotations/[id]/route.ts:81-126` is not wrapped in `prisma.$transaction` and skips `enforceInvoiceLimit`.
- **Containment Recommendation:** Add `verifyAuth` + `resolveAuthorizedCompany` + `companyId` scoping to both routes immediately upon Phase 1 approval, wrap `CONVERT_TO_INVOICE` in `$transaction`, and route `RECORD_PAYMENT` through `syncAuthoritativePayment`.

### Finding FIN-03 — Service POS Drops `assignedStaffId`, Disconnects eTIMS, & Risks Double M-Pesa STK Push
- **Category:** Service POS Integration | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:**
  1. `AdminPOSClient.tsx:748` sends `assignedStaffId: selectedStaffId`, but `app/api/shop/serviceOrders/route.ts:168, 247-251` reads `appointment.staffId || incoming.staffId || appointment.provider` — silently dropping `assignedStaffId`.
  2. `AdminPOSClient.tsx:757-759` sends `receiptMode`, `skipEtims`, `customerPin`; `serviceOrders/route.ts:108-110` stores them in `paymentData`, but `centralizedCreateOrder.ts`, `processOrderPayment.ts`, and `syncPayment.ts` never trigger KRA eTIMS.
  3. `AdminPOSClient.tsx:882-948` runs an M-Pesa STK push via `/api/pos/mpesa/stkpush`, then `finalizeSale` (`725`) posts to `/api/shop/serviceOrders` which calls `processOrderPayment` (`lib/orders/processOrderPayment.ts:152-200`) — risking a second STK push because `transactionReference` (`L746`) is not forwarded to mark the order already paid.
  4. `serviceOrders/route.ts:308-310` catches booking/job-card creation errors with `console.warn` and still returns HTTP `201`.

### Finding FIN-04 — `syncAuthoritativePayment` Does Not Update `Invoice` or `ServiceJobCard`
- **Category:** Payment Reconciliation | **Severity:** Medium–High | **Priority:** P1 | **Confidence:** High
- **Evidence:** `lib/payments/syncPayment.ts:35-305` updates `Payment`, `CustomerOrder`, and `ServiceBooking` (`depositPaid: true`, `paymentStatus: COMPLETED`, `AWAITING_DEPOSIT` -> `CONFIRMED`), but does not update `Invoice.amountPaid`/`status` or `ServiceJobCard` payment/approval state.

---

## 2. Scenario Matrix (Current Behavior vs Target)

| Scenario | Current System Behavior | Required Target Behavior |
|---|---|---|
| Customer approves estimate | `trackorder` `PATCH` hardcodes stage (`WASHING`/`CLEANING_IN_PROGRESS`/`IN_REPAIR`); no `Quotation` status update | Updates `Quotation.status = ACCEPTED` + `ServiceJobCard.isApprovedByCustomer = true` + notifies staff |
| Customer rejects estimate | **Not implemented** (`REJECT_QUOTE` missing in UI and API) | Sets `Quotation.status = REJECTED`, moves job card to `ESTIMATED`/`ON_HOLD`, notifies staff |
| Additional parts/labor needed | Lump-sum `finalAmount` overwrite without approval gate | Appends `ServiceJobCardLineItem`, creates revised `Quotation`, requires customer re-approval |
| Customer pays deposit / balance | Deposit via `serviceOrders` -> `syncPayment` works; job-card balance is stubbed | Deposit & balance both flow through `CustomerOrder` + `Payment` + `syncAuthoritativePayment` + `Invoice` |
| Payment succeeds, job update fails | `serviceOrders` logs `console.warn` and returns `201` with `serviceBooking: null` | Wrap or emit compensatable outbox/alert so paid orders never silently lose their booking/job card |

