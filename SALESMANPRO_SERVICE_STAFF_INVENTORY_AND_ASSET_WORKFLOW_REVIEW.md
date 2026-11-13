# SalesmanPro Service Staff, Inventory & Asset Workflow Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `prisma/schema.prisma` (`StaffProfile`, `StaffSchedule`, `StaffLeave`, `LeaveRequest`, `InventoryItem`, `InventoryLog`, `ServiceJobCardLineItem`), `app/api/admin/staff/**`, `app/api/admin/leave/route.ts`, `app/api/admin/inventory/**`, `lib/inventory/inventory-service.ts`, `lib/services/availabilityEngine.ts`

---

## 1. Staff, Schedule & Leave Findings

### Finding STAFF-01 — Leave Model Split (`LeaveRequest` vs `StaffLeave`) & Staff Deletion Bug
- **Category:** Staff & Availability | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:**
  - `app/api/admin/leave/route.ts:22, 50` reads/writes `prisma.leaveRequest`.
  - `lib/services/availabilityEngine.ts:210` only queries `prisma.staffLeave`.
  - `app/api/admin/staff/[id]/route.ts:126, 128` calls `prisma.staffLeave.deleteMany({ where: { staffId: id } })` and `prisma.staffPayroll.deleteMany({ where: { staffId: id } })`, whereas both `StaffLeave` (`schema.prisma:10928`) and `StaffPayroll` (`10951`) use `userId`, not `staffId`.
- **Business Impact:** Staff leave approved via `/api/admin/leave` does not block appointments; staff deletion fails or leaves orphaned records.
- **Recommended Solution:** Query both `StaffLeave` and `LeaveRequest` in `availabilityEngine.ts`, and fix `staff/[id]/route.ts` to scope deletions by `userId`.

### Finding STAFF-02 — No Staff Skills, Service Eligibility, or Job-Card Assignment UI
- **Category:** Staff Assignment | **Severity:** Medium–High | **Priority:** P1 | **Confidence:** High
- **Evidence:** `StaffProfile` (`schema.prisma:7543-7597`) has no `skills` or `eligibleListingIds` field (`calculateServiceAvailability` at `availabilityEngine.ts:184-202` treats all `isPosActive` staff as eligible for every service). Meanwhile, `app/admin/[slug]/job-cards/page.tsx` has no UI to assign or reassign `assignedStaffId`, and `PATCH /api/services/bookings` (`app/api/services/bookings/route.ts:229-243`) accepts `crewStaffIds` without validating tenant ownership.
- **Recommended Solution:** Add technician assignment/reassignment with `auditHistory` logging on `/job-cards`, validate `crewStaffIds` belong to `context.companyId`, and add optional `eligibleStaffIds` / skill tags on `marketplaceListings` / `StaffProfile`.

---

## 2. Inventory, Parts & Asset Findings

### Finding INV-01 — `ServiceJobCardLineItem` Disconnected from `InventoryItem` & `executeStockMutation`
- **Category:** Inventory & Parts | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:**
  - `InventoryItem` (`schema.prisma:3698-3717`), `InventoryLog` (`3719-3732`), `executeStockMutation` (`lib/inventory/inventory-service.ts`), and `/api/admin/inventory/adjust` provide atomic stock deduction and audit logging.
  - `ServiceJobCardLineItem` (`schema.prisma:15003-15016`) has `productId String? @db.ObjectId` (with no `@relation` to `Product`), `itemType` (`PART | LABOR | FEE`), `quantity`, `unitCost`, and `totalCost` — but **zero** API/UI/inventory code reads or writes it.
- **Recommended Solution:** Do **not** build a second stock system. Add CRUD endpoints on `/api/services/jobcards` (or `/api/services/jobcards/[id]/items`) for `ServiceJobCardLineItem` that invoke `executeStockMutation` when `PART` items with a `productId` are consumed/returned.

### Finding INV-02 — Customer Asset Metadata (`servicePayload`) Not Surfaced in UI
- **Category:** Asset Tracking | **Severity:** Medium | **Priority:** P2 | **Confidence:** High
- **Evidence:** `lib/services/verticalProfiles.ts` defines `intakeFields` per vertical (garments, vehicle plate/mileage, appliance serial/model, property rooms/sqft), and `ServiceJobCard.servicePayload` (`schema.prisma:14923`) is designed to hold them, but `job-cards/page.tsx` renders only a generic `summary` textarea. `prisma.asset` (`/api/admin/inventory-assets`) is for internal company fixed assets, not customer-owned items.
- **Recommended Solution:** Render `getVerticalProfile(vertical).intakeFields` dynamically in the job-card intake/detail form and persist them to `ServiceJobCard.servicePayload`.

