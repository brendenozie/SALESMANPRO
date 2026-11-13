# SalesmanPro Service Security, Performance & Reliability Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `app/api/admin/quotations/[id]/route.ts`, `app/api/admin/invoices/[id]/route.ts`, `app/api/pos/mpesa/stkpush/route.ts`, `app/api/pos/mpesa/status/route.ts`, `app/api/services/bookings/route.ts`, `app/api/admin/appointments/**`, `lib/pos/mpesaService.ts`, `lib/notifications/notificationService.ts`, `lib/whatsapp/queue/**`

---

## 1. Verified Security & Tenant Isolation Findings

| ID | Severity | Priority | Endpoint / File | Verified Vulnerability / Risk |
|---|---|---|---|---|
| **SEC-01** | **Critical** | **P0** | `DELETE /api/admin/quotations/[id]` (`route.ts:224-245`) | Unauthenticated & no tenant check; any caller with an ID can delete any tenant's quotation. |
| **SEC-02** | **Critical** | **P0** | `POST /api/pos/mpesa/stkpush` (`4-36`), `GET /api/pos/mpesa/status` (`4-36`) | No `withApiHandler`, auth, or rate limit; allows arbitrary STK pushes and leaks `phone`, `amount`, `mpesaReceiptNumber`, `companyId`. |
| **SEC-03** | **Critical** | **P0** | `GET/PATCH /api/admin/invoices/[id]` (`route.ts`) | Lacks `verifyAuth` / `resolveAuthorizedCompany` tenant scoping; `RECORD_PAYMENT` bypasses `syncAuthoritativePayment`. |
| **SEC-04** | **High** | **P0** | `POST /api/services/bookings` (`route.ts:72-182`) | Public (`requireAuth: false`) route trusts client-supplied `basePrice`, `totalAmount`, `depositAmount`, `depositPaid`, allowing `totalAmount: 0` or `depositPaid: true` spoofing. |
| **SEC-05** | **High** | **P0** | `/api/admin/appointments` & `[id]` (`84, 219`, `87, 180, 307`) | Ignores `context.companyId` and trusts `searchParams.get("companyId")` or `body.companyId` directly, bypassing `withApiHandler` tenant validation. |
| **SEC-06** | **High** | **P0** | `app/api/services/bookings/public/route.ts:23-70` | Global lookup if `companyId`/`slug` omitted + weak 6-digit phone suffix match + phone number in query URL (`?ref=&phone=`). |
| **SEC-07** | **Medium** | **P1** | `PATCH /api/services/bookings` (`229-243`) | Updates `crewStaffIds` without verifying staff belong to `context.companyId`. |

---

## 2. Performance & Reliability Findings

- **REL-01 (High):** `lib/pos/mpesaService.ts:46-54` stores STK Push state in `global.__mpesaPosTransactions` (in-memory `Map`), which breaks across serverless instances/restarts.
- **REL-02 (High):** `app/api/services/queue/route.ts` sends WhatsApp queue alerts fire-and-forget via `MetaWhatsAppClient` with no BullMQ retry queue or delivery log; `NotificationService` does not dispatch customer-facing SMS/WhatsApp/Email notifications for bookings or job cards.
- **REL-03 (Medium):** `lib/services/availabilityEngine.ts:225-231` omits `resourceId` from the `serviceBooking` `select`, so `resourceBusy` (`291-307`) never triggers.
- **REL-04 (Medium):** `app/admin/[slug]/job-cards/page.tsx` loads up to 200 records in a single unpaginated client fetch without server-side filtering or cursor pagination.
- **REL-05 (Unverified):** Live MongoDB `$transaction` behavior and BullMQ worker bootstrapping (`createNotificationWorker`, `createWhatsAppWorker`) were not verified at runtime (tests use `installPrismaMock`).

