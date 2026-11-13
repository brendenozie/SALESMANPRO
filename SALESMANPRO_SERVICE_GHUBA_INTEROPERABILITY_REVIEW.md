# SalesmanPro Service & Ghuba Interoperability Review

**Phase:** 0 — Read-Only Audit  
**Primary Files Inspected:** `lib/marketplace/publicationService.ts`, `app/ghuba/productlist/[id]/ProductPageClient.tsx`, `lib/services/serviceLifecycle.ts`, `app/api/admin/post-market-list/route.ts`, `app/admin/[slug]/service-pos/page.tsx`

---

## 1. Catalogue & Ghuba Findings

### Finding GHU-01 — `normalizeOrderChannel("GHUBA")` Rewrites `"GHUBA"` to `"WEBSITE"`
- **Category:** Ghuba Attribution | **Severity:** Medium–High | **Priority:** P1 | **Confidence:** High
- **Evidence:** `app/ghuba/productlist/[id]/ProductPageClient.tsx:476-556` submits `channel: "GHUBA"` to `POST /api/services/bookings`, but `normalizeOrderChannel()` in `lib/services/serviceLifecycle.ts:144-160` omits `"GHUBA"` from `VALID_ORDER_CHANNELS` and silently coerces it to `"WEBSITE"`.
- **Recommended Solution:** Add `"GHUBA"` to `OrderChannel` / `VALID_ORDER_CHANNELS` (or preserve a `sourceChannel` attribute) so Ghuba-originated bookings retain attribution through `ServiceJobCard` and `CustomerOrder`.

### Finding GHU-02 — `syncApprovedSharedFields()` Throws `ReferenceError` (`createdListing`)
- **Category:** Marketplace Publication | **Severity:** High | **Priority:** P0 | **Confidence:** High
- **Evidence:** `lib/marketplace/publicationService.ts:388` calls `await invalidatePublicCaches(product.companyId, product.company?.slug, createdListing.id);` inside `syncApprovedSharedFields()`, where `createdListing` is undefined.
- **Recommended Solution:** Pass the updated listing's `id` instead of `createdListing.id`.

### Finding GHU-03 — Duration String Parsing & Missing Booking Reference on Ghuba Confirmation
- **Category:** Ghuba Booking UX | **Severity:** Medium | **Priority:** P2 | **Confidence:** High
- **Evidence:** `ProductPageClient.tsx:503` runs `Number((listing as any).duration) || 60`, defaulting `"45 mins"` to `60`. On success (`539-550`), the modal closes after 2s without displaying `result.data.bookingReference` or linking to `/site/[slug]/service-provider/trackorder`.

### Finding GHU-04 — Cross-Tenant Global Fallback in `service-pos/page.tsx` & Missing `itemType` on `marketplaceListings`
- **Category:** Catalogue Isolation | **Severity:** High | **Priority:** P0 | **Confidence:** High
- **Evidence:** `prisma/schema.prisma:3919-4169` (`marketplaceListings`) has no `itemType` discriminator. `app/admin/[slug]/service-pos/page.tsx:165-195` falls back to querying **global** active `marketplaceListings` across all companies if the current store has 0 listings.
- **Recommended Solution:** Remove the global cross-tenant fallback immediately in Phase 1 and add a service/product classification on `marketplaceListings` without duplicating the catalogue.
