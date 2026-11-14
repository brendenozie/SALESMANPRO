# SalesmanPro — Service Job-Card Target UX & Lifecycle Workflow (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Evaluation of `/admin/[slug]/job-cards` intake experience, vertical-specific mandatory fields, operational dashboard/queues/pagination/mobile UX, and the complete end-to-end service lifecycle.  
**Status:** Read-only architecture & UX specification.

---

## 1. Current UX Audit Findings

### `JC-UX-01` — Hardcoded 200-Card Flat Fetch & Missing Operational Queues
- **Priority:** P2 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/services/jobcards/route.ts:56-59` and `app/admin/[slug]/job-cards/page.tsx:33-62, 113-128, 343-391`.
- **Current Behavior:** `GET /api/services/jobcards` hardcodes `take: 200` with no cursor/offset pagination; `page.tsx` filters in-memory by 6 tabs (`ALL`, `INTAKE`, `AWAITING_APPROVAL`, `IN_PROGRESS`, `READY`, `COMPLETED`), `verticalFilter`, and `searchQuery` (`jobNumber`, `customerName`, `customerPhone`). There are no queues/filters for **Unassigned**, **Overdue (`estimatedReadyDate < now`)**, **Outstanding Payment**, **Assigned Staff**, or **Date Range**, and `CANCELLED` has no tab.
- **Root Cause:** Early MVP table/grid implementation.
- **Business Impact:** Shops with >200 historical jobs silently lose older active cards; managers cannot spot unassigned or overdue work.
- **Recommendation:** Add server-side pagination (`page`/`limit` or cursor), `assignedStaffId`, `unassignedOnly`, `overdueOnly`, `dateFrom`/`dateTo`, and `search` query params to `GET /api/services/jobcards`, plus quick-filter pills (`Unassigned`, `Overdue`, `Awaiting Approval`, `Ready for Collection`, `Unpaid Balance`).
- **Existing Infrastructure to Reuse:** `app/api/services/jobcards/route.ts` `GET` handler.
- **Compatibility Risks:** Low; preserve default response shape `{ success: true, data, meta: { total, page, limit } }`.
- **Acceptance Criteria:** Searching or filtering across >200 job cards queries MongoDB directly and surfaces overdue/unassigned queues.

---

### `JC-UX-02` — Mobile Drawer Line-Item Grid & Terminal Stage Dropdown Guard
- **Priority:** P2 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/job-cards/page.tsx:590-601, 709` and `lib/services/verticalProfiles.ts:291-303`.
- **Current Behavior:**
  - The line-item form in the drawer (`L709`) uses `grid-cols-12` (`col-span-3/4/2/3`) without responsive mobile stacking (`grid-cols-1 sm:grid-cols-12`), cramping inputs on phones.
  - The stage `<select>` (`L590-601`) remains enabled on `COMPLETED`/`CANCELLED` cards even though `isValidJobStageTransition` (`verticalProfiles.ts:297`) rejects transitions out of terminal stages.
- **Root Cause:** Minor UI responsiveness and disabled-state omissions.
- **Business Impact:** Awkward tablet/mobile workshop entry and avoidable `400` errors on terminal cards.
- **Recommendation:** Stack line-item inputs on small screens (`grid-cols-1 sm:grid-cols-12`) and disable the stage `<select>` when `stage` is `COMPLETED` or `CANCELLED`.
- **Existing Infrastructure to Reuse:** `app/admin/[slug]/job-cards/page.tsx`, `lib/services/verticalProfiles.ts`.
- **Compatibility Risks:** None.
- **Acceptance Criteria:** Drawer line-item form is usable at 375px width; terminal job cards lock stage edits in UI.

---

## 2. Recommended 8-Section Job-Card Intake Experience

Replace the flat 5-field inline form (`page.tsx:400-485`) with a **structured 2-tab / 8-section Intake Drawer or Wizard** supporting both **Path A (From Existing Booking/Order)** and **Path B (Walk-In / New Intake)**:

1. **Section 1 — Customer (`POSCustomerSelector`):** Search by name/phone (normalized via `normalizePhoneNumber`) or create customer on the spot; show compact history badge (past bookings/jobs/orders).
2. **Section 2 — Service & Booking Link:**
   - *Path A:* Search & pick an existing `ServiceBooking` / `CustomerOrder` (if a `ServiceJobCard` already exists for it, open that card instead of duplicating).
   - *Path B:* Pick a `SERVICE` listing from `marketplaceListings` + vertical (`VERTICAL_PROFILES`). Only create a `ServiceBooking` if a scheduled time slot/dispatch is needed — never force a booking for unscheduled drop-offs.
3. **Section 3 — Item, Asset, or Site Details (`servicePayload` via `VERTICAL_PROFILES`):**
   - `DRYCLEANING_LAUNDRY`: garment/piece count (mandatory), fabric & stains, special care instructions.
   - `AUTOMOTIVE_REPAIR`: vehicle registration/plate (mandatory), make/model, mileage.
   - `APPLIANCE_ELECTRONICS`: device type (mandatory), brand/model, serial number, reported fault.
   - `CLEANING_MAINTENANCE` / `PLUMBING_ELECTRICAL`: service address (mandatory), property/site details, access instructions.
4. **Section 4 — Inspection & Intake Notes:** `inspectionNotes` / reported problem & initial diagnostic summary.
5. **Section 5 — Staff Assignment:** Optional `assignedStaffId` dropdown from `/api/admin/staff` showing active technicians, current open job count, and approved-leave warning.
6. **Section 6 — Initial Estimate:** Optional `estimatedLaborCost`, `estimatedPartsCost`, `estimatedReadyDate`.
7. **Section 7 — Attachments & Evidence:** `beforePhotos` upload (optional at intake, available in drawer for `beforePhotos` / `afterPhotos`).
8. **Section 8 — Confirmation & Job Creation:** Summary review showing linked Customer, Booking/Service, Technician, and Vertical -> creates (or opens existing) `ServiceJobCard` with next-step CTAs (*Open Parts Drawer*, *Send Quote*, *Settle in POS*).

---

## 3. Complete End-to-End Service Lifecycle & Convergence Rules

```mermaid
flowchart TD
    C["Customer (Consumer + normalized phone)"] --> PATH{"Intake Channel"}
    PATH -->|"Website / Ghuba / Scheduled POS"| B["ServiceBooking (Slot Lock + Optional Deposit)"]
    PATH -->|"POS Service Order"| O["CustomerOrder"]
    PATH -->|"Unscheduled Walk-In Drop-Off"| JC
    O -->|"requiresJobCard or createJobCard"| B
    B -->|"1:1 lookup prevents duplicate"| JC["ServiceJobCard (INTAKE / DIAGNOSING)"]
    JC -->|"Assign / Reassign"| ST["StaffProfile (assignedStaffId)"]
    JC -->|"Add PART (Product) / LABOR / FEE"| LI["ServiceJobCardLineItem + executeStockMutation"]
    LI -->|"CREATE_QUOTATION"| Q["Quotation v1..N (SENT)"]
    Q -->|"notifyCustomerJobCardStage (?token=)"| TR["Customer Tracking Portal"]
    TR -->|"APPROVE_QUOTE (pinned quotationId)"| WORK["Execution Stages (IN_REPAIR / WASHING -> QUALITY_CONTROL)"]
    TR -->|"REJECT_QUOTE (pinned quotationId)"| REV["DIAGNOSING / ESTIMATED (Revise Quote) or CANCELLED"]
    WORK -->|"READY_FOR_COLLECTION + WhatsApp/SMS"| POS["Service POS (?jobCardId=...&ref=...)"]
    POS -->|"Cash / M-Pesa (PosMpesaTransaction)"| INV["Invoice (CONVERT_TO_INVOICE) + Payment + CustomerOrder"]
    INV -->|"Settlement Complete"| DONE["ServiceJobCard (COMPLETED) + Customer Collection"]
    JC -->|"CANCELLED"| RST["Restore PART Stock + Optional Refund"]
```

### Transition & Authorization Rules
- **Allowed Transitions:** Enforced by `isValidJobStageTransition(vertical, fromStage, toStage)` in `lib/services/verticalProfiles.ts`; `COMPLETED` and `CANCELLED` are terminal.
- **Authorization Required:** All admin job-card creation, line-item edits, staff reassignments, quotation creation, and POS settlements require `withApiHandler(..., { requireAuth: true, requireTenant: true })` scoped by `context.companyId`.
- **Customer Approval Required:** Moving from `AWAITING_APPROVAL` to execution (`IN_REPAIR` etc.) should warn/require `isApprovedByCustomer === true` (unless staff explicitly records verbal/in-person override in `auditHistory`).
- **Non-Coupled Transitions:** Approving a `Quotation` **never** marks a job card `COMPLETED` or `PAID`; only authoritative financial settlement (Service POS / `RECORD_PAYMENT`) closes the balance.

