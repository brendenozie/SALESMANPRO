# SalesmanPro Service Management Baseline Benchmark

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Methodology:** Evidence-based scoring strictly on verified repository code and current user-facing functionality. No points awarded for planned features, mock data, or unverified claims.

---

## Baseline Score Summary: **46.5 / 100**

| Evaluation Area | Weight | Baseline Score | % of Max |
|---|---:|---:|---:|
| Product structure and navigation | 8 | 3.0 | 37.5% |
| Service catalogue and configuration | 8 | 4.0 | 50.0% |
| Booking and appointment workflows | 12 | 6.5 | 54.2% |
| Calendar and availability | 10 | 4.5 | 45.0% |
| Staff and resource management | 8 | 4.0 | 50.0% |
| Service delivery and job management | 10 | 5.0 | 50.0% |
| Customer experience | 10 | 5.5 | 55.0% |
| Financial and commercial workflows | 8 | 4.0 | 50.0% |
| Communication and notifications | 6 | 4.5 | 75.0% |
| Dashboards and analytics | 6 | 2.0 | 33.3% |
| Ghuba Marketplace interoperability | 5 | 1.0 | 20.0% |
| Security, performance and reliability | 9 | 2.5 | 27.8% |
| **TOTAL** | **100** | **46.5** | **46.5%** |

---

## Detailed Area-by-Area Evidence

### 1. Product Structure and Navigation (**3.0 / 8**)
- **Works:** `AdminLayout.tsx` + `CATEGORY_MENUS.ts` + `lib/vertical-dashboard-resolver.ts` provide role/category-based navigation.
- **Does Not Work / Missing:** `AdminLayout.tsx:218-222` aliases shadow tailored `"Barbershop Store"` and `"Dry Cleaning"` menus; `/quotations` is missing from sidebar; `/calendar` duplicates `/appointments`; triple customer routes (`/consumers`, `/storeclients`, `/clients`); irrelevant Transport/Blogs clutter.

### 2. Service Catalogue and Configuration (**4.0 / 8**)
- **Works:** `/admin/[slug]/services` (`AdminServicesClient.tsx`) configures price, duration, `ServicePricingModel`, `ServiceVerticalCategory`, `totalCapacity`, `minNoticePeriod`, `deliveryMethod`.
- **Does Not Work / Missing:** Overloaded onto 108-column `marketplaceListings`; `Service` model (`schema.prisma:7615`) is an unlinked stub; no `ServiceAddon`, `ServiceVariation`, `ServicePackage`, or `ServiceResource`.

### 3. Booking and Appointment Workflows (**6.5 / 12**)
- **Works:** `ServiceBooking` (`schema.prisma:14782`), `createAuthoritativeServiceBooking`, `transitionServiceBookingStatus` (`lib/services/serviceLifecycle.ts`), WhatsApp AI booking (`lib/whatsapp/actions/services/getServiceAvailability.ts`), POS walk-in (`service-pos`).
- **Does Not Work / Missing:** 4 competing booking models (`ServiceBooking`, `Appointment`, `FinanceAppointment`, `Booking`); no "New Appointment" modal on `/appointments`; no multi-service visits; no recurring bookings; no queue/ticket engine; runtime crashes in `app/api/services/bookings/public/route.ts`.

### 4. Calendar and Availability (**4.5 / 10**)
- **Works:** `calculateServiceAvailability` (`lib/services/availabilityEngine.ts`) evaluates `StaffSchedule`, `StaffLeave`, `bufferTimeMinutes`, `totalCapacity`, and `minNoticeMinutes`.
- **Does Not Work / Missing:** `/admin/[slug]/calendar` is a list duplicate of `/appointments` with no Day/Week/Month/Staff grid; calendar ignores `availabilityEngine`; UTC timezone skew (`parseDateBoundsUTC`); unassigned bookings block all staff (`lines 316-321`); no holidays or physical resources.

### 5. Staff and Resource Management (**4.0 / 8**)
- **Works:** `StaffProfile`, `StaffSchedule` (`/admin/[slug]/staff-schedules`), `StaffLeave`, POS login codes (`/api/pos/staff`).
- **Does Not Work / Missing:** Weekly template only (no ad-hoc shifts/multiple breaks); no staff-to-service skill eligibility; no `Resource` model (chairs/bays/rooms); no inline staff assignment on `/appointments`.

### 6. Service Delivery and Job Management (**5.0 / 10**)
- **Works:** `ServiceJobCard` (`schema.prisma:14860`), `/admin/[slug]/job-cards`, sequential job numbers (`DRY-`, `AUTO-`), 17 `ServiceJobStage` values, `beforePhotos`/`afterPhotos`, `customerSignature`.
- **Does Not Work / Missing:** Untyped `servicePayload Json?`; no `JobCardLineItem` or parts inventory deduction; invalid `totalPrice` update at `jobcards/route.ts:249`; Drycleaning dashboard links to retail `/orders` instead of `/job-cards`.

### 7. Customer Experience (**5.5 / 10**)
- **Works:** Tenant storefront routing (`middleware.ts` -> `/site/[slug]/...`), guest & authenticated checkout, M-Pesa STK + Paystack/Stripe/PayPal, `ServiceBookingTracker.tsx`, WhatsApp AI booking.
- **Does Not Work / Missing:** Retail URLs/terminology (`products`, `trackorder`); self-service reschedule/quote approval/balance settlement broken by `public/route.ts` bugs; single-service checkout.

### 8. Financial and Commercial Workflows (**4.0 / 8**)
- **Works:** `Quotation` (`QuotationsClient.tsx`), `Invoice`, `CustomerOrder`, `Payment`, `TransactionLedger`, deposit + balance tracking.
- **Does Not Work / Missing:** `/quotations` omitted from sidebar; `Quotation` unlinked from `ServiceBooking`/`ServiceJobCard`; split payment state between `ServiceBooking` and `CustomerOrder`; non-atomic `serviceOrders/route.ts` risks payment without slot.

### 9. Communication and Notifications (**4.5 / 6**)
- **Works:** `NotificationService.publishEvent` (`lib/notifications/notificationService.ts`) with BullMQ + Redis Pub/Sub + inline fallback; `bookingReminderNotifier.ts` (24h/2h WhatsApp reminders with dedup); `OutreachMessageLog` & `NotificationDeliveryAttempt`.
- **Does Not Work / Missing:** Missing `@@index([status, bookingDate])` on `ServiceBooking` for reminder cron scans; `WhatsAppConversation` not FK-linked to `Consumer`/`Client`.

### 10. Dashboards and Analytics (**2.0 / 6**)
- **Works:** `lib/multi-vertical-dashboard-service.ts` queries live `ServiceBooking` and `ServiceJobCard` counts for Barbershop/Drycleaning.
- **Does Not Work / Missing:** Hardcoded mock "Chair Station Status" (`BarbershopDashboardClient.tsx:254-269`); synthetic `completedBookings * 1.5` hours worked (`ServiceProviderDashboard.tsx`); 404 links (`/feedback`, `/timesheet`); legacy `serviceprovider/[slug]/route.ts` queries old `Booking` model.

### 11. Ghuba Marketplace Interoperability (**1.0 / 5**)
- **Works:** `showOnGhuba`/`ghubaAdminApproved` listing attributes and `TransactionLedger` / `attributeOrderFinancials` commission logic for standard orders.
- **Does Not Work / Missing:** `app/ghuba/productlist/[id]/ProductPageClient.tsx` routes "Book Service" to Real Estate `POST /api/admin/showings` instead of `ServiceBooking`/`CustomerOrder`; `lib/marketplace/publicationService.ts:67-77` marks service listings with `authoritativeQty === 0` as `SOLD`.

### 12. Security, Performance and Reliability (**2.5 / 9**)
- **Works:** `withSlotLock` (Redis + mutex + Prisma transaction) and idempotency keys in `lib/services/serviceLifecycle.ts`; `requireTenant: true` in `app/api/services/bookings/route.ts` and `jobcards/route.ts`.
- **Does Not Work / Missing:** Critical IDOR in `app/api/admin/staff/[id]/route.ts`; unauthenticated admin creation in `actions/staff.ts`; missing tenant checks in `admin/staff/route.ts`, `admin/appointments/route.ts`, `calendar-services/route.ts`, `quotations/[id]/route.ts`; nullable `companyId` on `CustomerOrder`/`Payment`/`marketplaceListings`; runtime crashes in `public/route.ts` and `jobcards/route.ts:249`.

