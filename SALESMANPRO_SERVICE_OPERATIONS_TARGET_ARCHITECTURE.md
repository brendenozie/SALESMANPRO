# SalesmanPro Service Operations Target Architecture

**Phase:** 0 — Read-Only Architecture Recommendation

---

## 1. Core Design Principle: Reuse Existing Authoritative Engines

Do **not** create a second booking, payment, quotation, inventory, or notification system. Connect SalesmanPro’s existing subsystems cleanly:

1. **Service Catalogue & Discovery (`marketplaceListings`)**:
   - Keep `marketplaceListings` as the single commercial offering for Storefront, Service POS, and Ghuba.
   - Add a `listingType` / `itemType` discriminator (`"PRODUCT" | "SERVICE" | ...`) so Service POS and `/services` filter cleanly without duplicating catalogues, and remove the cross-tenant global fallback in `app/admin/[slug]/service-pos/page.tsx`.
2. **Customer Identity (`Consumer`)**:
   - `Consumer` (1:1 `User`) is the authoritative customer record across `ServiceBooking`, `CustomerOrder`, `Quotation`, `Invoice`, `WhatsAppConversation`, and (via `consumerId`) `ServiceJobCard`.
3. **Booking vs Work Order (`ServiceBooking` vs `ServiceJobCard`)**:
   - `ServiceBooking` owns the **scheduled slot, staff/resource reservation, channel (`GHUBA`/`WEBSITE`/`POS`/`WHATSAPP`), and deposit**.
   - `ServiceJobCard` owns **workshop intake, diagnostics, `servicePayload` (asset/garment/vehicle metadata), `ServiceJobCardLineItem` (parts/labor/fees), QA, and collection**.
   - **Creation rule (driven by `VERTICAL_PROFILES.requiresJobCard`)**:
     - Appointment-only verticals (`BARBERSHOP`, `SALON_BEAUTY`, `SPA_MASSAGE`, `CONSULTING_COACHING`) use `ServiceBooking` + `ServiceQueueTicket` (walk-ins) and **do not** spawn `ServiceJobCard`.
     - Processing/field/quote verticals (`DRYCLEANING_LAUNDRY`, `AUTOMOTIVE_REPAIR`, `APPLIANCE_ELECTRONICS`, `CLEANING_MAINTENANCE`, `PLUMBING_ELECTRICAL`) spawn `1..N` `ServiceJobCard`s from a booking or directly from walk-in intake.
4. **Itemized Costing & Inventory (`ServiceJobCardLineItem` + `executeStockMutation`)**:
   - `ServiceJobCardLineItem` (`PART | LABOR | FEE`) stores workshop line items; `PART` items linked to `Product` consume/return stock atomically via `lib/inventory/inventory-service.ts` (`executeStockMutation`).
5. **Commercial Documents & Checkout (`Quotation` -> `Invoice` / `CustomerOrder` -> `Service POS` -> `Payment`)**:
   - Job-card estimates generate/update a formal `Quotation` (`jobCardId`) with `DRAFT -> SENT -> ACCEPTED | REJECTED -> CONVERTED`.
   - Customer approval/rejection in `/site/[slug]/service-provider/trackorder` updates **both** `Quotation` and `ServiceJobCard`, triggers `NotificationService` (staff + customer), and blocks unauthorized post-approval price changes without a revised quote.
   - Balance collection hands off to **Service POS** (`/admin/[slug]/service-pos?jobCardId=...`) or `createOrder` -> `processOrderPayment` -> `syncAuthoritativePayment`, ensuring thermal/eTIMS receipts, M-Pesa persistence in MongoDB, and `Invoice`/`ServiceBooking`/`ServiceJobCard` reconciliation.
6. **POS Walk-In Queue & Customer Display (`/pos/cfd`)**:
   - Keep `POSWalkInQueuePanel` integrated inside Service POS & Barbershop Dashboard, feeding `/api/services/queue/public` and `/pos/cfd` via `BroadcastChannel` + polling.
7. **Notifications (`NotificationService` + `WhatsApp` BullMQ)**:
   - Extend `NotificationService` to dispatch customer-facing WhatsApp/SMS/Email alerts (booking confirmed, quote ready, quote approved/rejected, ready for collection, queue called) via durable BullMQ jobs instead of fire-and-forget calls.

---

## 2. Responsibility Mapping Summary

| Responsibility | Authoritative Model / Service | Action Required |
|---|---|---|
| Service Catalogue | `marketplaceListings` + `VERTICAL_PROFILES` | Add `itemType` filter; remove global POS fallback |
| Booking & Availability | `ServiceBooking` + `availabilityEngine.ts` + `serviceLifecycle.ts` | Select `resourceId`, unify `LeaveRequest`/`StaffLeave`, preserve `"GHUBA"` channel |
| Walk-In Queue | `ServiceQueueTicket` + `POSWalkInQueueDrawer` + `/pos/cfd` | Move WhatsApp alerts onto durable queue |
| Work Order & Stages | `ServiceJobCard` + `verticalProfiles.ts` | Fix `inspectionNotes`/`finalAmount` contract, enforce vertical stage transitions |
| Parts & Inventory | `ServiceJobCardLineItem` + `executeStockMutation` | Wire API/UI to `InventoryItem` |
| Quotes, Invoices & POS | `Quotation` + `Invoice` + `CustomerOrder` + `AdminPOSClient` + `syncPayment` | Secure `DELETE`/`PATCH` routes, fix `assignedStaffId` in `serviceOrders`, wire `jobCardId` POS handoff |
| Customer Tracking | `ServiceBookingTracker` + `/api/services/bookings/public` | Add tokenized links, exact phone match, `REJECT_QUOTE`, DB-backed M-Pesa status |

