# SalesmanPro — Service Customer Identity & Intake Recommendation (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Evaluation of `Consumer`, `Client`, `CustomerOrder`, `ServiceBooking`, `ServiceJobCard`, phone normalization, deduplication, and reusable customer selector components.  
**Status:** Read-only architecture & readiness audit.

---

## Answers to Key Architectural Questions

1. **Is `Consumer` or `Client` the canonical customer entity?**
   - **`Consumer` is the canonical commerce & service-operations customer entity** (`prisma/schema.prisma:4430-4524`), because `ServiceBooking.consumerId` directly references `Consumer`, and `Consumer` holds `loyaltyPoints`, `loyaltyTier`, `creditAccounts`, `serviceBookings`, `deliveries`, `totalOrders`, and `totalSpent`.
   - `Client` (`prisma/schema.prisma:3170-3212`) is the CRM/B2B entity (`Invoice`, `Quotation`, `Case`, `FinanceAppointment`).

2. **Are both models actively used?**
   - **Yes.** `lib/pos/posCustomerService.ts:203-294` (`createPOSCustomer`) atomically creates `User` + `Client` + `Consumer` together in a `prisma.$transaction`, and `searchPOSCustomers` (`L11-128`) queries `Client` then enriches from `Consumer` and `CustomerOrder`. `app/api/admin/contacts/search/route.ts` also queries both `Client` and `Consumer`.

3. **How do existing bookings and orders identify customers?**
   - **`ServiceBooking`** (`prisma/schema.prisma:14815-14819`): Optional `consumerId` (`-> Consumer.id`) plus required snapshot fields `customerName`, `customerPhone`, and optional `customerEmail`.
   - **`CustomerOrder`** (`prisma/schema.prisma:4622-4626`): Optional `consumerId` plus snapshot fields `name`, `email`, `phone` (and `channelPhone` / `externalCustomerId`).
   - **Verified ID Mismatch Quirk (`JC-CUST-01`):** `lib/pos/posCustomerService.ts:64-76, 110-111` sets `POSCustomerRecord.id = User.id` and `POSCustomerRecord.consumerId = Consumer.id`. `AdminPOSClient.tsx:740` sends `currentCustomer?.id` (`User.id`) as `consumerId` into `CustomerOrder`, whereas `ServiceBooking.consumerId` is a Prisma foreign key to `Consumer.id`!

4. **Can a job reliably resolve its customer through an existing booking or order?**
   - **Partially.** If `ServiceJobCard.bookingId` is set, `booking.consumerId` resolves to `Consumer`. However, walk-in job cards have `bookingId = null`, and `CustomerOrder.consumerId` inconsistently stores `User.id` in POS orders vs. `Consumer.id` in other flows.

5. **Should `ServiceJobCard` have a direct customer reference?**
   - **Yes — minimum viable addition: optional `consumerId String? @db.ObjectId` -> `Consumer` (with `@@index([consumerId])`)** on `ServiceJobCard`, while retaining `customerName` and `customerPhone` as immutable point-in-time snapshots. This aligns `ServiceJobCard` directly with `ServiceBooking.consumerId` (`Consumer`) without breaking walk-in creation or requiring a destructive migration.

6. **How should walk-in customers be represented?**
   - **Customer-first resolution via `createPOSCustomer` / `POSCustomerSelector`:** Search by normalized phone or name; if found, attach `consumerId` (`Consumer.id`) + snapshot `customerName`/`customerPhone`. If new, create `User` + `Client` + `Consumer` (with a synthetic scoped email if the customer only provides name + phone) so walk-ins immediately enter the loyalty, quotation, and service-history graph. For anonymous quick cash walk-ins where staff explicitly skip registration, allow `consumerId: null` with required `customerName` + `customerPhone` snapshots.

7. **How should duplicate customer records be prevented?**
   - Standardize **all** customer lookup/creation paths on `normalizePhoneNumber` from `lib/whatsapp/normalizePhone.ts` (converting `07...` / `01...` / `+254...` -> `254...`) before matching or saving `User.phone`, and deduplicate within `companyId` on normalized phone (and normalized lowercase email when provided).

8. **How should customer history combine bookings, jobs, orders, quotations, and payments?**
   - Query by `consumerId` (`Consumer.id`), plus fallback match on normalized `customerPhone` within `companyId` (to capture legacy snapshot-only records), aggregating `ServiceBooking`, `ServiceJobCard`, `Quotation`, `Invoice`, `CustomerOrder`, and `Payment` into a single customer timeline drawer.

---

## Verified Findings

### `JC-CUST-01` — `CustomerOrder.consumerId` vs `ServiceBooking.consumerId` Identifier Mismatch
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `lib/pos/posCustomerService.ts:64-112, 299-300`, `app/admin/[slug]/service-pos/AdminPOSClient.tsx:740`, and `prisma/schema.prisma:4622, 14815`.
- **Current Behavior:** `POSCustomerSelector` returns `id: user.id` and `consumerId: consumer.id`. `AdminPOSClient.tsx:740` sends `consumerId: currentCustomer?.id` (`User.id`) to `POST /api/shop/serviceOrders`, which passes it to `createAuthoritativeServiceBooking` (`ServiceBooking.consumerId`, which expects `Consumer.id`).
- **Root Cause:** Confusion between `User.id` (`POSCustomerRecord.id`) and `Consumer.id` (`POSCustomerRecord.consumerId`).
- **Business Impact:** Linking a POS-selected customer to `ServiceBooking` fails foreign-key semantics or misses `Consumer` relations (loyalty/history).
- **Recommendation:** Pass `currentCustomer.consumerId || currentCustomer.id` with explicit resolution in `serviceOrders/route.ts` to map `User.id` -> `Consumer.id` for `ServiceBooking.consumerId`.
- **Existing Infrastructure to Reuse:** `lib/pos/posCustomerService.ts`, `components/pos/POSCustomerSelector.tsx`.
- **Compatibility Risks:** Low; resolving `User.id` -> `Consumer.id` on the server is backwards-compatible.
- **Acceptance Criteria:** Selecting an existing customer in POS or Job Cards links `ServiceBooking.consumerId` and `ServiceJobCard.consumerId` to the `Consumer.id` record.

---

### `JC-CUST-02` — Fragmented Phone Normalization Causes Duplicate Customers
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `lib/pos/posCustomerService.ts:151`, `lib/whatsapp/normalizePhone.ts:8-37`, `lib/orders/centralizedCreateOrder.ts:157-159`, and `lib/services/jobCardNotifier.ts:8-13`.
- **Current Behavior:** `createPOSCustomer` only `.trim()`s `phone` (`L151`) before exact-match `user.phone` deduplication, whereas `normalizePhoneNumber` (`lib/whatsapp/normalizePhone.ts`) canonicalizes `07XX...` and `+2547XX...` to `2547XX...`.
- **Root Cause:** Multiple ad-hoc phone normalizers exist across modules.
- **Business Impact:** Entering `0712345678` in Job Cards/POS after a customer booked online with `+254712345678` creates a duplicate customer record and fragments history.
- **Recommendation:** Use `normalizePhoneNumber` from `lib/whatsapp/normalizePhone.ts` inside `createPOSCustomer`, `searchPOSCustomers`, `ServiceBooking`, and `ServiceJobCard` intake.
- **Existing Infrastructure to Reuse:** `lib/whatsapp/normalizePhone.ts`.
- **Compatibility Risks:** Low; search should match both raw digits and normalized `254...` format for legacy records.
- **Acceptance Criteria:** Searching or creating with `0712345678`, `+254712345678`, or `254712345678` resolves to the same customer record.

---

### `JC-CUST-03` — `ServiceJobCard` Lacks Direct `consumerId` & `/job-cards` Lacks `POSCustomerSelector`
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `prisma/schema.prisma:14890-14915` and `app/admin/[slug]/job-cards/page.tsx:63-70, 400-485`.
- **Current Behavior:** `ServiceJobCard` only stores `customerName` and `customerPhone`. `app/admin/[slug]/job-cards/page.tsx` renders plain text inputs instead of reusing `components/pos/POSCustomerSelector.tsx`.
- **Root Cause:** Initial job-card page was built as a standalone form without connecting to `posCustomerService`.
- **Business Impact:** Staff must re-type returning customer details manually, cannot view customer history during intake, and risk creating unlinked records.
- **Recommendation:** Add optional `consumerId String? @db.ObjectId` (`Consumer`) to `ServiceJobCard` and embed `POSCustomerSelector` (reused from `components/pos/POSCustomerSelector.tsx`) as Step 1 of the Job Card intake flow, showing a compact customer history summary (recent bookings/jobs/orders).
- **Existing Infrastructure to Reuse:** `components/pos/POSCustomerSelector.tsx`, `GET/POST /api/pos/customers`.
- **Compatibility Risks:** Low; optional `consumerId` preserves all existing snapshot-only records.
- **Acceptance Criteria:** Staff can search/select an existing customer or create a new customer via `POSCustomerSelector` during job-card intake without duplicate creation.

