# SalesmanPro — Service Staff Assignment Workflow Review (Phase 0.2)

**Audit Date:** 2026-11-14  
**Scope:** Evaluation of `StaffProfile`, `StaffSchedule`, `StaffLeave`, `LeaveRequest`, `availabilityEngine.ts`, existing staff assignment UIs (`calendar/`, `service-pos/`), and `/job-cards` staff assignment requirements.  
**Status:** Read-only architecture & readiness audit.

---

## Executive Summary

SalesmanPro already has tenant-scoped `StaffProfile` management (`/api/admin/staff`), `StaffSchedule` shifts (`/api/services/schedules`), unified `StaffLeave` + `LeaveRequest` checking (`lib/services/availabilityEngine.ts`), and working staff `<select>` dropdowns in `app/admin/[slug]/calendar/page.tsx` and `app/admin/[slug]/service-pos/AdminPOSClient.tsx`. The backend `ServiceJobCard` already has `assignedStaffId`, and `POST`/`PATCH /api/services/jobcards` validate `assignedStaffId` against `companyId`. What is missing is **exposing a reusable staff selector and workload/availability cues in `/admin/[slug]/job-cards`**, plus tightening `employmentStatus: "ACTIVE"` and audit-logging reassignments.

---

## Verified Findings

### `JC-STAFF-01` — `/admin/[slug]/job-cards` Has No Staff Selector or Reassignment UI
- **Priority:** P1 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/admin/[slug]/job-cards/page.tsx:63-70, 130-162, 619-772` and `app/api/services/jobcards/route.ts:148-156, 463-471`.
- **Current Behavior:** `POST` and `PATCH /api/services/jobcards` accept and validate `assignedStaffId` against `StaffProfile` (`companyId`), and `GET` returns `assignedStaff { id, jobTitle, user: { name, phone } }`. However, `job-cards/page.tsx` neither displays `assignedStaff` on cards/drawer nor provides a dropdown to assign or reassign a technician during intake or later.
- **Root Cause:** UI was not wired to `/api/admin/staff`.
- **Business Impact:** Managers cannot assign technicians, filter by unassigned jobs, or balance workshop workload from `/job-cards`.
- **Recommendation:**
  - Support assigning a technician **during intake** (optional) and **assigning/reassigning later** from the card/drawer.
  - Reuse `/api/admin/staff` (active `StaffProfile`s) and display each technician's active job-card count (workload) + whether they are on approved leave today.
  - Record `fromStaffId` / `toStaffId` in `ServiceJobCard.auditHistory` whenever `assignedStaffId` changes.
- **Existing Infrastructure to Reuse:** `GET /api/admin/staff` (`app/api/admin/staff/route.ts`), `calculateServiceAvailability` (`lib/services/availabilityEngine.ts`), staff `<select>` pattern in `AdminAppointementsClient.tsx:537-547` and `AdminPOSClient.tsx:1275-1287`.
- **Compatibility Risks:** None.
- **Acceptance Criteria:** Staff can assign/reassign a technician during intake or in the job drawer, see assigned technician on each card, and view reassignment entries in `auditHistory`.

---

### `JC-STAFF-02` — `jobcards/route.ts` Does Not Check `employmentStatus: "ACTIVE"` on Assignment
- **Priority:** P2 | **Confidence:** High
- **Verification Method:** Direct inspection of `app/api/services/jobcards/route.ts:148-156, 463-471` vs `lib/services/serviceLifecycle.ts:249-256`.
- **Current Behavior:** `serviceLifecycle.ts` checks `{ id: assignedStaffId, companyId, employmentStatus: "ACTIVE" }`, whereas `jobcards/route.ts` only checks `{ id: assignedStaffId, companyId }`.
- **Root Cause:** Minor validation omission in `jobcards/route.ts`.
- **Business Impact:** Terminated or inactive staff profiles could be assigned to new job cards.
- **Recommendation:** Add `employmentStatus: "ACTIVE"` to the `staffProfile.findFirst` check in `POST` and `PATCH /api/services/jobcards`, and surface a non-blocking warning if the staff member has an `APPROVED` leave overlapping today.
- **Existing Infrastructure to Reuse:** `StaffLeave` + `LeaveRequest` queries in `lib/services/availabilityEngine.ts:210-227`.
- **Compatibility Risks:** Low; only affects new/updated assignments.
- **Acceptance Criteria:** Inactive `StaffProfile` assignment returns `400`/`404`.

---

### `JC-STAFF-03` — Single `assignedStaffId` vs Multiple Technicians Evaluation
- **Priority:** P3 | **Confidence:** High
- **Verification Method:** Direct inspection of `prisma/schema.prisma:14914, 14842`.
- **Current Behavior:** `ServiceJobCard` has a single `assignedStaffId` (`StaffProfile?`), whereas `ServiceBooking` has both `assignedStaffId` and `crewStaffIds String[] @default([])` (`L14842`) for multi-person field crews.
- **Root Cause:** Workshop job cards normally have one primary owner/lead technician.
- **Business Impact:** Sufficient for 90% of workshop/salon/laundry jobs; field teams dispatched from a booking already have `booking.crewStaffIds`.
- **Recommendation:** Keep `assignedStaffId` as the primary accountable owner on `ServiceJobCard` (do **not** build a parallel staff/team system). If a job was created from a `ServiceBooking` with `crewStaffIds`, display the crew read-only from `booking.crewStaffIds` in the drawer; only add `crewStaffIds` to `ServiceJobCard` later if multi-tech commission splitting is requested.
- **Existing Infrastructure to Reuse:** `ServiceJobCard.assignedStaffId`, `ServiceBooking.crewStaffIds`.
- **Compatibility Risks:** None.
- **Acceptance Criteria:** Primary technician ownership works cleanly via `assignedStaffId` without duplicating staff models.

