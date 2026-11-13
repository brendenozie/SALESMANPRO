# SalesmanPro × Ghuba Marketplace — Service Interoperability Audit

**Audit Date:** 2026-11-13  
**Objective:** Certify that operational service management upgrades preserve full compatibility with Ghuba Marketplace discovery, feeds, moderation, and merchant listings (`marketplaceListings`).

## 1. Preserved `marketplaceListings` Contract

All existing Ghuba Marketplace fields and moderation flags remain untouched and authoritative:
- **Listing IDs & URLs:** Existing `marketplaceListings.id` ObjectIds are referenced directly via `ServiceBooking.marketplaceListingId` and `ServiceJobCard.marketplaceListingId` — merchants do **not** need to recreate listings.
- **Discovery & Moderation Flags:** `showOnGhuba`, `ghubaStatus`, `ghubaAdminApproved`, `tags`, `images`, `videos`, `pricingTiers`, and `description` are never mutated by booking or job-card operations.
- **Operational Mapping:** `lib/services/availabilityEngine.ts` reads `duration`, `totalCapacity`, `isAvailable`, and `minNoticePeriod` from `marketplaceListings` on demand, defaulting safely when a legacy listing omits operational metadata.

## 2. End-to-End Ghuba → Provider Attribution Flow

1. **Discovery (`lib/ghuba-feed-service.ts`):** Queries `marketplaceListings` filtered by `showOnGhuba`, `ghubaStatus: "APPROVED"`, and `ghubaAdminApproved: true`.
2. **Availability (`GET /api/services/availability`):** Accepts `companyId` and `serviceId` (the `marketplaceListingId`), computes live capacity/duration against `StaffSchedule`, `StaffLeave`, and active `ServiceBooking` records.
3. **Checkout & Payment (`POST /api/shop/serviceOrders` & `POST /api/services/bookings`):**
   - `CustomerOrder` is created and paid via `processOrderPayment`.
   - `createAuthoritativeServiceBooking` creates the linked `ServiceBooking` with `marketplaceListingId`, `orderId`, `channel`, and `idempotencyKey`.
4. **Provider Dashboard & Work Orders:**
   - Bookings appear in `app/admin/[slug]/appointments/page.tsx` and `getBarbershopDashboardData` (`lib/multi-vertical-dashboard-service.ts`) with the original `marketplaceListing.title`.
   - `ServiceJobCard` links to both `bookingId` and `marketplaceListingId` for item-processing, repair, and field-service fulfillment.

## 3. Legacy Listing Handling

Listings without `duration` or `totalCapacity` configured default to `durationMinutes = 30` (or caller-supplied duration) and `capacity = 1` (or active staff count) in `availabilityEngine.ts`, preventing booking failures on older Ghuba service listings.

