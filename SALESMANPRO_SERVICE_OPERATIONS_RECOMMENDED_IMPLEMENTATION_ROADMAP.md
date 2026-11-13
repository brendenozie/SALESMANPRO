# SalesmanPro Service Operations Recommended Implementation Roadmap

**Phase:** 0 — Audit & Planning Only (Awaiting Explicit Approval Before Phase 1)

---

## Phase 1 — Security, Data Integrity & Contract Fixes (P0)
- **Objective:** Close critical unauthenticated/cross-tenant vulnerabilities and eliminate verified data-loss bugs.
- **Exact Scope:**
  1. Secure `DELETE /api/admin/quotations/[id]` and `GET/PATCH /api/admin/invoices/[id]` with `verifyAuth` + `resolveAuthorizedCompany` + `companyId` scoping; wrap `CONVERT_TO_INVOICE` in `$transaction`.
  2. Secure `POST /api/pos/mpesa/stkpush` and `GET /api/pos/mpesa/status` with `withApiHandler` (`requireAuth: true, requireTenant: true, requireRateLimit: true`) and persist M-Pesa STK state in MongoDB (`Payment`) instead of `global.__mpesaPosTransactions`.
  3. Enforce `context.companyId` in `/api/admin/appointments` and `[id]` instead of trusting request `companyId`.
  4. Recompute authoritative pricing/deposit server-side in `POST /api/services/bookings` (ignore client-supplied `totalAmount: 0` / `depositPaid: true` on public calls).
  5. Remove global cross-tenant fallback in `app/admin/[slug]/service-pos/page.tsx`.
  6. Fix `lib/marketplace/publicationService.ts:388` `createdListing` `ReferenceError` and preserve `"GHUBA"` channel in `normalizeOrderChannel`.
  7. Fix `intakeNotes` -> `inspectionNotes` and `estimatedAmount` -> `estimatedLaborCost`/`finalAmount` contract mismatch between `app/admin/[slug]/job-cards/page.tsx` and `app/api/services/jobcards/route.ts`.
- **Acceptance Criteria:** Zero unauthenticated/cross-tenant mutations; job card intake notes and initial estimates persist and display; Ghuba bookings retain `"GHUBA"` channel.

## Phase 2 — Operational Workflow & Staff/Availability Foundation (P1)
- **Objective:** Enforce vertical-correct job lifecycles, unify staff leave/schedules, and fix Service POS -> Booking/JobCard bridging.
- **Exact Scope:**
  1. Add `PHOTOGRAPHY_EVENTS` to `VERTICAL_PROFILES` and enforce backend `allowedJobStages` + stage transition validation in `jobcards/route.ts` / `serviceLifecycle.ts`.
  2. Unify `StaffLeave` and `LeaveRequest` in `availabilityEngine.ts`, add `resourceId` to `existingBookings` `select`, validate `StaffSchedule`/leave in `createAuthoritativeServiceBooking`, fix `staff/[id]` deletion (`userId`), and validate `crewStaffIds` tenant ownership.
  3. Fix `app/api/shop/serviceOrders/route.ts` to read `assignedStaffId`, avoid silent booking failures on paid orders, and prevent double M-Pesa STK push when `transactionReference` is already paid.
  4. Add `itemType` classification to `marketplaceListings` so Service POS and `/services` filter cleanly.
- **Acceptance Criteria:** Approved leave blocks availability; Service POS preserves `assignedStaffId`; invalid job-card stage transitions return `400`.

## Phase 3 — Commercial, Inventory & Customer Approval Integration (P1 / P2)
- **Objective:** Connect `ServiceJobCardLineItem`, `InventoryItem`, `Quotation`, `Invoice`, `Service POS`, and `trackorder`.
- **Exact Scope:**
  1. Wire `ServiceJobCardLineItem` CRUD into `/api/services/jobcards` and invoke `executeStockMutation` for `PART` items.
  2. Connect `ServiceJobCard` -> `Quotation` (`jobCardId`) -> `CONVERT_TO_INVOICE` -> `syncAuthoritativePayment` (updating `Invoice` and `ServiceJobCard`).
  3. Replace stubbed `collectBalance` with Service POS handoff (`/admin/[slug]/service-pos?jobCardId=...`) and wire `receiptMode`/eTIMS submission.
  4. Upgrade `ServiceBookingTracker` & `/api/services/bookings/public`: tokenized tracking links, strict tenant + phone verification, `REJECT_QUOTE`, stage-gated approval banner, vertical-aware post-approval stage, and slot-locked `RESCHEDULE`.
- **Acceptance Criteria:** End-to-end flow `Intake -> LineItems (Stock Deducted) -> Quotation -> Customer Approve/Reject -> Service POS Balance -> Invoice Paid` passes integration tests.

## Phase 4 — Operational UX, Notifications & Observability (P2)
- **Objective:** Transform `/job-cards` into an actionable workshop workspace and add durable customer notifications.
- **Exact Scope:**
  1. Upgrade `/job-cards` with operational queue tabs (`Intake`, `Awaiting Approval`, `In Progress/QA`, `Ready for Collection`), search/filters, technician assignment, dynamic `VERTICAL_PROFILES.intakeFields` (`servicePayload`), and detail drawer.
  2. Extend `NotificationService` + BullMQ workers for durable customer WhatsApp/SMS/Email alerts (quote sent, approved/rejected, ready for collection, queue called).
- **Proposed Test Strategy (Distinguishing Mocked vs Integration):**
  - **Mocked Unit/Lifecycle (`tests/service-management.test.ts`)**: Job-card contract, stage transition rules, `collectBalance`, quote approve/reject, `availabilityEngine` leave/resource checks.
  - **Live MongoDB Integration Tests**: Atomic `$transaction` slot locking, `executeStockMutation` part deduction, `CONVERT_TO_INVOICE`, `syncAuthoritativePayment` idempotency.
  - **E2E / Security Tests**: Tenant isolation matrix across `/api/admin/quotations/[id]`, `/api/admin/invoices/[id]`, `/api/admin/appointments`, `/api/pos/mpesa/*`, `/api/services/bookings/public`.

