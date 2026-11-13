# SalesmanPro Multi-Vertical Service Management — Remediation Log

**Date:** 2026-11-13

## Summary of Changes Implemented

1. **Schema & Prisma Client (`prisma/schema.prisma`)**
   - Added `Company.serviceBookingPolicies Json?`.
   - Added `ServiceBooking.bookingReference`, `idempotencyKey`, `conversationId`, `auditHistory`, and indexes.
   - Added `ServiceJobCard.auditHistory`.
   - Validated schema and regenerated Prisma Client v5.22.0.

2. **Availability Engine (`lib/services/availabilityEngine.ts`)**
   - Fixed UTC date boundary parsing (`parseDateBoundsUTC`).
   - Enforced `APPROVED` `StaffLeave` filtering (using `StaffLeave.userId` matched against `StaffProfile.userId`).
   - Enforced `StaffSchedule.isWorking === false`, shift breaks, `bufferTimeMinutes`, past-slot filtering for today, and `minNoticeMinutes`.
   - Loaded `marketplaceListings` (`duration`, `totalCapacity`, `isAvailable`, `minNoticePeriod`).
   - Stripped staff `email` PII from returned `staffMembers`.

3. **Authoritative Lifecycle Engine (`lib/services/serviceLifecycle.ts`)**
   - Implemented `withSlotLock` (in-process mutex + Redis `acquireIdempotencyLock`) and `prisma.$transaction` conflict checking.
   - Enforced `idempotencyKey` deduplication and `ALLOWED_BOOKING_TRANSITIONS` state machine with `auditHistory`.
   - Added non-blocking `NotificationService.publishEvent` dispatches.

4. **API Hardening & Bridging**
   - `app/api/services/availability/route.ts`: Rate-limited public endpoint with 24-char ObjectId validation.
   - `app/api/services/bookings/route.ts`: Tenant-scoped `GET`/`PATCH` (`requireTenant: true`, `context.companyId`); `POST` wired to `createAuthoritativeServiceBooking` (returns HTTP 409 on `SlotConflictError`).
   - `app/api/services/jobcards/route.ts`: Tenant-scoped `GET`/`POST`/`PATCH` with cross-tenant ownership verification on `PATCH`.
   - `app/api/services/schedules/route.ts`: Created tenant-scoped `GET`/`POST` endpoints for `StaffSchedule`.
   - `app/api/shop/serviceOrders/route.ts`: Bridged `createOrder` + `processOrderPayment` with `createAuthoritativeServiceBooking`.

5. **WhatsApp AI Actions (`lib/whatsapp/actions/services/getServiceAvailability.ts`)**
   - Rewired `bookService`, `confirmServiceBooking`, and `cancelServiceBooking` to `createAuthoritativeServiceBooking` and `transitionServiceBookingStatus` with `bookingReference` lookup and legacy `Appointment` fallback.

6. **Storefront Checkout & Admin UI Integration**
   - Connected `ScheduleStep` in `app/site/[slug]/service-provider/checkout/CheckoutClient.tsx` and `app/site/[slug]/bookings/checkout/CheckoutClient.tsx` to `GET /api/services/availability` and enabled weekend scheduling.
   - Removed fabricated revenue/capacity calculations in `lib/multi-vertical-dashboard-service.ts` and mock default metrics in `ServiceProviderDashboard.tsx`, `BarbershopDashboardClient.tsx`, and `DrycleaningDashboardClient.tsx`.
   - Wired `prisma.serviceBooking` into `app/admin/[slug]/appointments/page.tsx`.
   - Created `app/admin/[slug]/job-cards/page.tsx` and `app/admin/[slug]/staff-schedules/page.tsx` and linked both in `constant/CATEGORY_MENUS.ts` for Service Provider, Barbershop, and Drycleaning menus.

