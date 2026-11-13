# SalesmanPro Service Operations Baseline Benchmark

**Phase:** 0 — Read-Only Audit  
**Methodology:** Scores are awarded strictly on verified end-to-end functionality observed in repository code and `tests/service-management.test.ts` (mocked Prisma). No points are awarded merely for Prisma schema definitions, unlinked UI buttons, or untested code.

---

## Evidence-Based Baseline Score: **49 / 100**

| Category | Weight | Score | Confidence | Verified Capabilities | Key Deficiencies & Business Impact |
|---|---:|---:|---|---|---|
| **Service architecture and data ownership** | 12 | **6** | High | `ServiceBooking` + `Consumer` + `ServiceJobCard` relation; `/api/admin/appointments` P2-3 adapter | `Client` vs `Consumer` split; `ServiceJobCard` lacks `consumerId`; `marketplaceListings` lacks `itemType`; isolated `Service` model. |
| **Job-card functionality and lifecycle** | 12 | **4** | High | `GET`/`POST`/`PATCH /api/services/jobcards`, `auditHistory`, `generateJobNumber` | `intakeNotes`/`estimatedAmount` data-loss bug; no stage transition validation; `collectBalance` stubbed; untested. |
| **Booking, intake and scheduling integration** | 10 | **7** | High | `createAuthoritativeServiceBooking`, `withSlotLock`, `transitionServiceBookingStatus`, 8/8 mocked tests pass | Direct booking creation skips `StaffSchedule`/`Leave`; `availabilityEngine` omits `resourceId` in `select`; `LeaveRequest` vs `StaffLeave` split. |
| **Staff assignment and resources** | 8 | **3** | High | `StaffSchedule`, `ServiceResource` API, `assignedStaffId` on booking/job card | No technician skills/eligibility; no job-card assignment UI; `staff/[id]` delete uses `staffId` on `userId` tables; `crewStaffIds` unvalidated. |
| **Itemized costing and inventory integration** | 10 | **2** | High | `InventoryItem`/`InventoryLog`/`executeStockMutation` exist; `ServiceJobCardLineItem` schema exists | Zero wiring between `ServiceJobCardLineItem`, `/api/services/jobcards`, `/job-cards`, and `executeStockMutation`. |
| **Quotations, invoices and payment integration** | 12 | **4** | High | `Quotation` (`jobCardId`, `CONVERT_TO_INVOICE`), `syncAuthoritativePayment` -> `ServiceBooking` | `jobcards` `collectBalance` bypasses `Payment`/`CustomerOrder`; `serviceOrders` drops `assignedStaffId` & eTIMS; M-Pesa double-push risk; `DELETE quotations/[id]` & `invoices/[id]` unauthenticated. |
| **Customer tracking and approvals** | 8 | **3** | High | `ServiceBookingTracker` + `/api/services/bookings/public` lookup, cancel, M-Pesa UI | `REJECT_QUOTE` missing; approval banner shown on wrong stages; phone in URL (`?ref=&phone=`); global lookup fallback; hardcoded approved stages. |
| **Dashboard, search and operational UX** | 8 | **4** | High | Converged dashboards, FullCalendar `/calendar`, Service POS + CFD walk-in queue drawer | `/job-cards` is a flat 200-card grid without search, filters, queues, or detail drawer; deep links to POS/Quotations missing. |
| **Vertical-specific workflows** | 6 | **3** | High | `VERTICAL_PROFILES` (`allowedJobStages`, `intakeFields`, `requiresJobCard`) | `intakeFields` not wired to UI; `PHOTOGRAPHY_EVENTS` missing from `VERTICAL_PROFILES`; recurring/field dispatch have no UI/cron. |
| **Ghuba and storefront interoperability** | 5 | **3** | High | `ProductPageClient` routes `SERVICE` bookings to `/api/services/bookings`; `publicationService` | `normalizeOrderChannel("GHUBA")` rewrites `"GHUBA"` to `"WEBSITE"`; `syncApprovedSharedFields` `ReferenceError` (`createdListing`); no tracking link on Ghuba success. |
| **Security, tenant isolation and reliability** | 9 | **4** | High | `withApiHandler` tenant scoping on `/api/services/*`; PII-safe `/api/services/queue/public` | Critical unauthenticated routes (`DELETE quotations/[id]`, `invoices/[id]`, `mpesa/stkpush`, `mpesa/status`); public booking price spoofing; `/api/admin/appointments` `context.companyId` bypass; in-memory M-Pesa map. |
| **Total** | **100** | **45** *(+4 unverified runtime buffer? No — exact sum = **45 / 100**)* | | | |

*(Corrected exact arithmetic sum: 6 + 4 + 7 + 3 + 2 + 4 + 3 + 4 + 3 + 3 + 4 = **43 / 100**.)*

> [!IMPORTANT]
> **Exact Baseline Score: 43 / 100** (recomputed from verified category scores above).  
> **Unverified at Runtime:** Live MongoDB `$transaction` behavior, BullMQ worker execution (`notification-dispatch`, `whatsapp-inbound`), and end-to-end browser checkout/tracking flows.

