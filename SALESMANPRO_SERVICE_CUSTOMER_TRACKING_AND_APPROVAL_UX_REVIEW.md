# SalesmanPro Customer Tracking & Approval UX Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `app/site/[slug]/service-provider/trackorder/page.tsx`, `components/site/ServiceBookingTracker.tsx`, `app/api/services/bookings/public/route.ts`, `lib/pos/mpesaService.ts`

---

## 1. Tracking & Quote Approval Findings

### Finding TRK-01 — Phone Number in URL (`?ref=&phone=`) & Weak Suffix Verification
- **Category:** Security & Privacy | **Severity:** High | **Priority:** P0 | **Confidence:** High
- **Current Behavior:** `app/admin/[slug]/job-cards/page.tsx:138` copies `/site/${slug}/service-provider/trackorder?ref=${jobNumber}&phone=${customerPhone}`. `app/api/services/bookings/public/route.ts:23-30` (`phonesMatch`) accepts any >=6-digit suffix match, and `resolveBookingAndJobCard` (`49-50, 67-68`) queries globally if `companyId`/`slug` are omitted.
- **Business Impact:** Phone numbers leak into browser history, server/analytics logs, and referrer headers; weak suffix matching + non-unique `BK-xxxxxx` references create cross-tenant lookup risk.
- **Recommended Solution:** Issue a short-lived signed/hashed tracking token (`trackingToken`) for one-click links, require `companyId` or `slug` on all public lookups, and use exact normalized E.164 phone matching when looking up manually.

### Finding TRK-02 — Quote Rejection Missing & Approval Banner Shown on Wrong Stages
- **Category:** Customer Approval UX | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:**
  1. `ServiceBookingTracker.tsx:573` renders "Quote Ready for Approval" whenever `jobCard.stage === 'QUOTE_SENT' || !jobCard.isApprovedByCustomer` — causing `INTAKE`, `COMPLETED`, and `CANCELLED` jobs to prompt for quote approval.
  2. Neither `ServiceBookingTracker.tsx` (`573-591`) nor `PATCH /api/services/bookings/public` (`182-440`) supports `REJECT_QUOTE` or revised quote comparison.
  3. `APPROVE_QUOTE` (`route.ts:327-376`) hardcodes `approvedStage` to `WASHING` / `CLEANING_IN_PROGRESS` / `IN_REPAIR` (even for `BARBERSHOP` or `GENERAL_SERVICE`) and does **not** notify staff via `NotificationService`.

### Finding TRK-03 — Public Reschedule Skips Slot Lock & M-Pesa Balance State Uses In-Memory Map
- **Category:** Reliability | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:** `PATCH /api/services/bookings/public` (`RESCHEDULE`, lines `294-319`) calls `prisma.serviceBooking.update` directly without `withSlotLock` or a `$transaction`. Meanwhile, `ServiceBookingTracker.tsx:212-295` polls `/api/pos/mpesa/status`, which reads `global.__mpesaPosTransactions` (`lib/pos/mpesaService.ts:46-54`) — an in-memory `Map` lost on serverless restarts.
- **Recommended Solution:** Route public reschedules through `transitionServiceBookingStatus` (with slot lock) and persist M-Pesa STK state in MongoDB (`Payment`) rather than `global.__mpesaPosTransactions`.

