# SalesmanPro & Ghuba Marketplace Service Interoperability Review

**Phase:** 0 — Discovery, Assessment and Recommendations  
**Status:** REVIEW AND RECOMMENDATION ONLY (No Implementation Performed)  
**Scope:** End-to-end interoperability between Ghuba Marketplace (`marketplaceListings`, `/ghuba/...`) and SalesmanPro provider operations (`ServiceBooking`, `ServiceJobCard`, `CustomerOrder`, `Payment`).

---

## 1. Current Interoperability Architecture

Ghuba Marketplace operates as a multi-vendor discovery and checkout layer directly on top of SalesmanPro's database:
- **Discovery & Search:** `app/ghuba/page.tsx`, `app/api/ghuba/search/route.ts`, `app/api/ghuba/listings/route.ts`
- **Listing Detail:** `app/ghuba/listings/[id]/page.tsx`, `app/ghuba/listings/[id]/GhubaListingDetailClient.tsx`
- **Checkout:** `app/ghuba/checkout/page.tsx`, `app/api/ghuba/checkout/route.ts`
- **Merchant Confirmation:** `app/api/ghuba/orders/[orderId]/confirm/route.ts`
- **Rider/Merchant Chat:** `prisma.ghubaOrderMessage` (`prisma/schema.prisma:4901-4920`)

### What Works Today
1. **Listing Attribution & Moderation:** `marketplaceListings` carries `companyId`, `sellerId`, `showOnGhuba`, `ghubaAdminApproved`, `ghubaStatus` ("APPROVED"), and `status` ("ACTIVE").
2. **Commission & Settlement Infrastructure (Orders):** `lib/payments/attribution.ts` (`attributeOrderFinancials`, `DEFAULT_GHUBA_COMMISSION_RATE = 0.05`) and `TransactionLedger` / `StoreSettlementBalance` exist for `CustomerOrder` settlements.

---

## 2. Critical Interoperability Breakages & Risks

1. **CRITICAL: Ghuba "Book Service" Routes to Real Estate `Showing` Instead of `ServiceBooking` (`app/ghuba/productlist/[id]/ProductPageClient.tsx`):**
   - At line 115, `itemType === "SERVICE"` blocks cart addition (`!product.capabilities.canAddToCart`).
   - Clicking "Book Service" (lines 120–135) calls `handleScheduleSubmit` (lines 24–75), which submits `{ companyId: listing.companyId, propertyId: listing.id }` to `POST /api/admin/showings` (`app/api/admin/showings/route.ts`) — writing into the **Real Estate `Showing`** table.
   - It **never** creates a `ServiceBooking`, `CustomerOrder`, or `ServiceJobCard`, **never** checks `availabilityEngine.ts`, and **never** collects a deposit/payment or Ghuba commission.
2. **Service Listings Marked `SOLD` on Publication (`lib/marketplace/publicationService.ts:67-77`):**
   - `publishProductToMarketplace` sets `isAvailable = Boolean((product.isAvailable ?? true) && authoritativeQty > 0)` and `listingMarketStatus: isAvailable ? "AVAILABLE" : "SOLD"`. Service listings without physical inventory (`authoritativeQty === 0`) are marked `SOLD`.
3. **Payment Sync Disconnect (`lib/payments/syncPayment.ts`):**
   - `syncAuthoritativePayment` updates `CustomerOrder.paymentStatus = "COMPLETED"` but never updates `ServiceBooking.depositPaid` or `ServiceBooking.paymentStatus`.
4. **Catalogue Overloading (`marketplaceListings`):**
   - Because `marketplaceListings` serves as both the Ghuba commercial listing and the provider's operational service definition, `companyId` is nullable (`String? @db.ObjectId`) and 108 mostly e-commerce columns (`isbn`, `size`, `color`, `buyingPrice`) clutter service configuration.

---

## 3. Recommended Interoperability Boundary (Preserving Ghuba Compatibility)

- **Principle:** Ghuba owns **discovery, attribution, marketplace checkout, and marketplace settlement**; SalesmanPro owns **service definition, availability, booking lifecycle, staff/resource assignment, and job execution**.
- **Actionable Fixes (for future implementation phase):**
  1. Keep `marketplaceListings` as the **commercial discovery/channel projection** linked 1:1 (or 1:N) to a clean operational `ServiceDefinition`, preserving all existing Ghuba listing IDs, moderation states, and URLs.
  2. Fix `lib/marketplace/publicationService.ts` (lines 67–77) so service listings do not require `authoritativeQty > 0` and are not marked `SOLD`.
  3. Replace the `POST /api/admin/showings` call in `app/ghuba/productlist/[id]/ProductPageClient.tsx` with a real service booking & checkout flow calling `GET /api/services/availability` and `POST /api/shop/serviceOrders` (creating `CustomerOrder` + `ServiceBooking` + `ServiceJobCard` atomically and accruing Ghuba commission).

