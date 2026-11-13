# SalesmanPro Service Provider Dashboard & Navigation Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `constant/CATEGORY_MENUS.ts`, `components/admin/ServiceProviderDashboard.tsx`, `components/admin/BarbershopDashboardClient.tsx`, `components/admin/DrycleaningDashboardClient.tsx`, `app/admin/[slug]/job-cards/page.tsx`, `app/admin/[slug]/calendar/page.tsx`, `app/admin/[slug]/service-pos/AdminPOSClient.tsx`

---

## 1. Navigation & Operational UX Assessment

### Finding UX-01 — Job-Cards Page Is a Flat 200-Card Grid Without Operational Queues
- **Category:** Operational UX | **Severity:** High | **Priority:** P1 | **Confidence:** High
- **Evidence:** `app/admin/[slug]/job-cards/page.tsx:274-391` renders all cards from `GET /api/services/jobcards` (`take: 200`) in a single flat grid with no search input, no vertical/stage tabs, no "Awaiting Approval" / "Ready for Collection" / "Unassigned" queues, and no technician assignment control.
- **Recommended Solution:** Upgrade `/job-cards` into an **Action-Queue Workspace** with tabs (`All Active`, `Intake & Diagnostics`, `Awaiting Approval`, `In Progress / QA`, `Ready for Collection`), search (`jobNumber`, customer, phone), vertical/staff filters, and a slide-over **Job Card Detail Drawer** (intake fields, technician assignment, line items, photos, quote/POS handoff, audit history).

### Finding UX-02 — Fragmented Entry Points Between Dashboard, Calendar, Job Cards, and Service POS
- **Category:** Information Architecture | **Severity:** Medium | **Priority:** P2 | **Confidence:** High
- **Current Behavior:** Staff must jump across `/serviceprovider` (KPIs), `/calendar` (appointments), `/job-cards` (work orders), `/quotations`, `/service-pos` (checkout & walk-in queue), and `/inventory` without deep links connecting a specific booking/job card to its quote or POS checkout.
- **Recommended Solution:** Preserve existing top-level navigation (`CATEGORY_MENUS.ts`), and connect workflows via deep links:
  - Calendar / Booking -> "Open Job Card" (for processing verticals) or "Checkout in Service POS"
  - Job Card -> "Create/View Quotation" (`/quotations?jobCardId=...`) and "Collect in Service POS" (`/service-pos?jobCardId=...`)
  - Service POS -> Live Queue modal + existing `/pos/cfd` lobby display (`POSSessionHeader.tsx`).
