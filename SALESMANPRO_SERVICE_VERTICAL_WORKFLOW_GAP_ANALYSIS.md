# SalesmanPro Service Vertical Workflow Gap Analysis

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `lib/services/verticalProfiles.ts`, `prisma/schema.prisma`, `app/api/services/queue/route.ts`, `app/api/services/recurring/route.ts`, `app/api/services/bookings/route.ts`

---

## 1. Operating Model Evaluation by Vertical

| Operating Model | Target Verticals | Needs Job Card? | Current System Status | Key Gaps |
|---|---|---|---|---|
| **A. Appointment-Based** | `BARBERSHOP`, `SALON_BEAUTY`, `SPA_MASSAGE`, `CONSULTING_COACHING` | **No** (Booking + POS + Queue only) | **Functional** (`ServiceBooking`, `availabilityEngine`, `ServiceQueueTicket`, `Service POS`) | `ServiceBookingItem` (multi-service) not exposed in storefront booking UI; leave split (`LeaveRequest` vs `StaffLeave`). |
| **B. Intake & Processing** | `DRYCLEANING_LAUNDRY`, `AUTOMOTIVE_REPAIR`, `APPLIANCE_ELECTRONICS` | **Yes** (1..N per booking/walk-in) | **Partially Functional** (`ServiceJobCard` + `verticalProfiles.ts`) | `intakeNotes`/`estimatedAmount` bug, no `ServiceJobCardLineItem` UI/stock deduction, no quote rejection, no photo/signature UI. |
| **C. Field Service** | `CLEANING_MAINTENANCE`, `PLUMBING_ELECTRICAL` | **Yes** (on dispatch/on-site) | **Schema/API Only** (`dispatchStatus`, `lat`/`lng`, `crewStaffIds` in `ServiceBooking`) | No technician mobile checklist UI, no `crewStaffIds` tenant validation, no travel-time buffer in `availabilityEngine`. |
| **D. Quote-Based** | Construction, Design, Specialized Repairs | **Yes** (post-approval) | **Disconnected** (`Quotation.jobCardId` exists, `CONVERT_TO_INVOICE` exists) | No `JobCard -> Quotation` creation flow, no revised quote approval UX in `trackorder`, `DELETE /api/admin/quotations/[id]` unauthenticated. |
| **E. Walk-In & Queue** | Barbershops, Repair Counters, Laundry Drop-off | Optional (only if processing) | **Implemented** (`/api/services/queue`, `public`, `/pos/cfd`, `POSWalkInQueueDrawer`) | Fire-and-forget WhatsApp alerts (no retry queue); untested at runtime. |
| **F. Recurring Services** | Scheduled Cleaning, Maintenance Contracts | **Yes** (per occurrence if field) | **API Only** (`/api/services/recurring`) | No automated cron/worker triggering `GENERATE_NEXT`, no recurring invoice generation, no UI. |

---

## 2. Shared Infrastructure vs Vertical-Specific Configuration
- **Shared across all verticals:** `marketplaceListings` (commercial offering), `Consumer` (customer), `ServiceBooking` (schedule/deposit), `Quotation` / `Invoice` / `CustomerOrder` / `Payment` (commercials), `Service POS` + `/pos/cfd` (counter checkout & lobby display), `NotificationService`.
- **Vertical-specific via `VERTICAL_PROFILES` (`lib/services/verticalProfiles.ts`):** `requiresJobCard`, `allowedJobStages`, `intakeFields`, `supportsWalkInQueue`, `supportsFieldDispatch`. (`PHOTOGRAPHY_EVENTS` must be added to `VERTICAL_PROFILES` to match `prisma/schema.prisma:14720`).

