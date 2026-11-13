# SalesmanPro Job-Card Functionality & Data Contract Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `app/admin/[slug]/job-cards/page.tsx`, `app/api/services/jobcards/route.ts`, `lib/services/verticalProfiles.ts`, `prisma/schema.prisma` (`ServiceJobCard`, `ServiceJobCardLineItem`), `tests/service-management.test.ts`

---

## 1. Verification of Reported Field-Name Mismatches

### Finding JC-01 — `intakeNotes` vs `inspectionNotes` Data-Loss Bug (VERIFIED)
- **Category:** API & UI Data Contract | **Severity:** High | **Priority:** P0 | **Confidence:** High
- **Current Behavior:** Intake notes entered in the "New Job Card" form are silently discarded on `POST`, and any existing `inspectionNotes` saved via other channels are never rendered on the job card UI.
- **Evidence:**
  1. Form state & submit (`app/admin/[slug]/job-cards/page.tsx:62, 96`): Sends `{ ..., intakeNotes: form.summary }`.
  2. API `POST` (`app/api/services/jobcards/route.ts:92, 142`): Destructures `inspectionNotes` and persists `inspectionNotes: inspectionNotes || null`. `intakeNotes` is ignored.
  3. API `PATCH` (`app/api/services/jobcards/route.ts:177, 224`): Only reads/updates `inspectionNotes`.
  4. UI card render (`app/admin/[slug]/job-cards/page.tsx:295-298`): Checks `{jc.intakeNotes && <p>{jc.intakeNotes}</p>}`.
  5. Prisma schema (`prisma/schema.prisma:14926`): Only `inspectionNotes String?` exists.
- **Tested Status:** Repository-verified; `tests/service-management.test.ts` does not test `jobcards/route.ts`.
- **Root Cause:** UI was authored against `intakeNotes` while schema/API use `inspectionNotes`.
- **Business Impact:** Technicians lose intake condition notes (e.g., scratches, stains, vehicle symptoms) on every work order created from `/job-cards`.
- **Recommended Solution:** Standardize on `inspectionNotes` as the canonical schema/API field (and optionally accept `intakeNotes` as a deprecated alias in `POST`/`PATCH` during transition), and update `page.tsx` to send and render `inspectionNotes`.
- **Acceptance Criteria:** Creating a job card with notes persists `inspectionNotes` in MongoDB and renders it on the card after reload.
- **Proposed Test Coverage:** API contract test for `POST /api/services/jobcards` verifying `inspectionNotes` persistence and retrieval via `GET`.

### Finding JC-02 — `estimatedAmount` vs `estimatedLaborCost` / `estimatedPartsCost` / `finalAmount` Bug (VERIFIED)
- **Category:** API & UI Data Contract | **Severity:** High | **Priority:** P0 | **Confidence:** High
- **Current Behavior:** Initial estimates entered in "New Job Card" are silently dropped (`0` saved), and cards with non-zero labor/parts estimates still display `KES 0`.
- **Evidence:**
  1. UI `POST` (`app/admin/[slug]/job-cards/page.tsx:63, 97`): Sends `estimatedAmount: form.estimatedAmount ? Number(form.estimatedAmount) : undefined`.
  2. API `POST` (`app/api/services/jobcards/route.ts:93-95, 143-145`): Reads `estimatedLaborCost = 0`, `estimatedPartsCost = 0`, `finalAmount = 0`; ignores `estimatedAmount`.
  3. UI display (`app/admin/[slug]/job-cards/page.tsx:304`): `jc.finalAmount ?? jc.estimatedAmount ?? 0`. Since `finalAmount` defaults to `0.0` in Prisma (`schema.prisma:14934`), `0 ?? undefined ?? 0` evaluates to `0` even when `estimatedLaborCost` or `estimatedPartsCost` is > 0.
  4. Quote/Collect fallback (`page.tsx:331, 354`): Uses `jc.finalAmount || jc.estimatedLaborCost || 0`, omitting `jc.estimatedPartsCost`.
- **Recommended Solution:** Accept `estimatedLaborCost`, `estimatedPartsCost`, and `finalAmount` (or map `estimatedAmount` into `estimatedLaborCost` / computed total) with Zod validation, and display `finalAmount > 0 ? finalAmount : (estimatedLaborCost + estimatedPartsCost)`.
- **Acceptance Criteria:** Initial estimate persists accurately and renders on the card; quote/collection modals default to `finalAmount || (estimatedLaborCost + estimatedPartsCost)`.

---

## 2. Additional Job-Card Contract & Workflow Deficiencies

### Finding JC-03 — No Backend Validation of `stage`, `vertical`, or Stage Transitions
- **Category:** Job Lifecycle | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Current Behavior:** `POST` (`app/api/services/jobcards/route.ts:85, 136`) and `PATCH` (`route.ts:174, 209-221`) accept any string for `stage` without validating against `ServiceJobStage`, `getVerticalProfile(vertical).allowedJobStages`, or transition rules.
- **Business Impact:** Invalid or out-of-order stages (e.g., jumping from `INTAKE` to `COMPLETED` or setting a laundry stage on an automotive job) can be persisted via API calls.
- **Recommended Solution:** Enforce vertical-aware stage validation (`getVerticalProfile(vertical).allowedJobStages`) and explicit transition guards in `lib/services/serviceLifecycle.ts` (analogous to `transitionServiceBookingStatus`).

### Finding JC-04 — Unused Vertical `intakeFields`, `servicePayload`, Photos, Signature, and `ServiceJobCardLineItem`
- **Category:** Job-Card Functionality | **Severity:** Medium–High | **Priority:** P2 | **Confidence:** High
- **Evidence:** `lib/services/verticalProfiles.ts` defines `intakeFields` per vertical (e.g., `garmentCount`, `vehiclePlate`, `applianceModel`), and `ServiceJobCard` defines `servicePayload`, `estimatedReadyDate`, `beforePhotos`, `afterPhotos`, `customerSignature`, and `lineItems` (`ServiceJobCardLineItem`). None of these are rendered in `job-cards/page.tsx` or returned/mutated by `jobcards/route.ts`.
- **Recommended Solution:** Render dynamic `intakeFields` from `getVerticalProfile(form.vertical)` into `servicePayload`, expose technician assignment (`assignedStaffId`), `estimatedReadyDate`, photo/signature evidence, and `ServiceJobCardLineItem` management in a job-card detail drawer.

### Finding JC-05 — Dead Code & Missing Vertical in Profiles
- **Category:** Code Quality | **Severity:** Low | **Priority:** P2 | **Confidence:** High
- **Evidence:** `STAGES` (`app/admin/[slug]/job-cards/page.tsx:16-34`) is unused. `PHOTOGRAPHY_EVENTS` (`schema.prisma:14720`, `page.tsx:47`) is absent from `VERTICAL_PROFILES` (`lib/services/verticalProfiles.ts:52-242`).

### Finding JC-06 — `jobcards/route.ts` Has Zero Automated Test Coverage
- **Category:** Testing | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:** `tests/service-management.test.ts:208-210` only stubs `serviceJobCard.create` for WhatsApp `bookService`; `GET`/`POST`/`PATCH` on `/api/services/jobcards` are never exercised.

