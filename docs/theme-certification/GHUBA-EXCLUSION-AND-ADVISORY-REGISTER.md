# GHUBA MARKETPLACE — EXCLUSION & ADVISORY REGISTER

**Programme:** SalesmanPro End-to-End Theme, Storefront, Customer Journey, Performance & Tenant-Isolation Certification  
**Status:** STRICT PROTECTION ACTIVE — ZERO GHUBA MODIFICATIONS PERFORMED  
**Date:** 2026-11-26  
**Scope:** Read-only boundary mapping and advisory-only risk register for Ghuba Marketplace (`ghuba@v1`, `app/ghuba/**`, `components/site/layouts/GhubaLayout/**`, and shared infrastructure).

---

## 1. Strict Exclusion Compliance Attestation

In accordance with Section 2 of the Certification Programme:

- **Zero modifications** were made to `app/ghuba/**`, `app/site/[slug]/ghuba/**`, `components/site/layouts/GhubaLayout/**`, `app/api/ghuba/**`, `lib/paymentsv2/ghuba.ts`, `lib/ghuba-slug.ts`, Ghuba database records, Ghuba seller/rider dashboards, or Ghuba payment configurations.
- **All 7 Ghuba-associated `Company` records** in MongoDB (identified by slug/name/domain/`storeOrigin === "GHUBA"`) were programmatically excluded from all Playwright browser walkthroughs, database probes, and storefront/admin tests.
- **Only 56 non-Ghuba canonical templates** (55 with live MongoDB stores + `saas@v1` unseeded) are included in the active certification and future repair roadmap. `ghuba@v1` (`GhubaLayout`) is registered in the master inventory purely for completeness with status **`EXCLUDED — PROTECTED`**.
- **Shared infrastructure boundary:** Before any future repair batch in Phase 4 touches any file listed in Section 2 below, explicit change-control approval and isolated regression testing are mandatory.

---

## 2. Mapped Ghuba Marketplace Boundary & Shared Infrastructure

Static AST/import analysis of `app/ghuba/**` (21 pages) and `app/api/**` (128 Ghuba-tagged API routes) identified **22 shared non-Ghuba modules** directly imported by Ghuba Marketplace:

| Category | Shared Module Path | Risk if Modified Without Isolation |
|---|---|---|
| **Auth & DB** | `@/lib/auth`, `@/server/db/prismadb`, `middleware.ts` | Could alter Ghuba buyer/seller/rider session resolution, cookie domain, or tenant routing |
| **Caching & Perf** | `@/lib/cache`, `@/lib/performance/storefrontConfig`, `@/lib/loadStore` | Could invalidate or alter Ghuba marketplace SSR/ISR caching behavior |
| **Contexts** | `@/contexts/ContextProvider`, `@/contexts/StoreContext` | Could affect Ghuba cart, user state, or multi-vendor store context |
| **Media & Reels** | `@/components/media/UnifiedReelPlayer`, `@/components/media/RiderDocumentUpload`, `@/lib/product-media-resolver` | Could break Ghuba short-form product reels or rider onboarding uploads |
| **Search & Discovery** | `@/components/search/UniversalSearchBar`, `@/components/search/CategoryAwareFilterDrawer`, `@/components/search/NoResultsFallback`, `@/lib/marketplace/categoryAttributeRegistry` | Could alter Ghuba marketplace search facets or category attribute filtering |
| **Benefits & Offers** | `@/components/benefits/BenefitDiscoveryBar`, `@/components/benefits/ConsumerMyBenefitsDashboard`, `@/components/benefits/PublicOpportunitiesDirectory` | Could affect Ghuba consumer benefit discovery and voucher application |
| **Hooks & SEO** | `@/hooks/useInfiniteProducts`, `@/hooks/useProductTelemetry`, `@/hooks/useScrollPositionPersistence`, `@/lib/seo`, `@/types/typings` | Could alter Ghuba infinite feed pagination, telemetry, or canonical SEO metadata |
| **Payments** | `lib/payments/paystack.ts`, `lib/payments/tillService.ts`, `lib/payments/syncPayment.ts` | Shared payment primitives used by both SalesmanPro stores and Ghuba checkout |

---

## 3. Advisory-Only Findings & Proposed Isolated Solutions

> **IMPORTANT:** Every item below is **ADVISORY ONLY — NOT IMPLEMENTED**. No changes have been executed against Ghuba or shared Ghuba dependencies.

### ADV-001: Duplicate Rider Dashboard Page File (`page.js` and `page.tsx`)
- **Label:** **ADVISORY ONLY — NOT IMPLEMENTED**
- **Evidence:** Next.js startup log emitted:
  `Duplicate page detected. app\site\[slug]\ghuba\rider\dashboard\page.js and app\site\[slug]\ghuba\rider\dashboard\page.tsx resolve to /site/[slug]/ghuba/rider/dashboard`
- **Affected Component:** `app/site/[slug]/ghuba/rider/dashboard/`
- **Risk:** Ambiguous route resolution in Next.js App Router depending on build environment/filesystem ordering; can cause stale JS page to shadow TypeScript page.
- **Proposed Isolated Solution (Requires Approval):** Confirm which file is authoritative (`page.tsx`), archive/remove the obsolete `page.js` in a dedicated Ghuba-approved PR.
- **Required Tests if Approved:** `npm run test:rider`, `npm run test:ghuba-fulfillment`, and live rider login walkthrough on `/ghuba/rider/dashboard`.

### ADV-002: Shared `TillPaymentService` Missing Tenant `companyId` Ownership Verification
- **Label:** **APPROVED BY USER & IMPLEMENTED IN ISOLATION** (2026-11-27)
- **Implementation Summary:** Added optional `expectedCompanyId?: string` to `ReviewTillPaymentInput` and `RejectTillPaymentInput` in `lib/payments/tillService.ts`. Enforces `order.companyId === expectedCompanyId` strictly when called by store-scoped `ADMIN`, while preserving `SUPER_ADMIN` and `GHUBA_ADMIN` platform-wide verification unchanged. Verified by `test:theme-ecosystem` **`H11`** and `npm run test:ghuba-fulfillment`.
- **Evidence:** `lib/payments/tillService.ts` (`adminConfirmPayment` lines 193–224 and `rejectPayment`) updates `prisma.customerOrder` by `orderId` alone without verifying `order.companyId === adminUser.companyId` for non-`SUPER_ADMIN` callers. Because `app/api/payments/till/admin-confirm/route.ts` and `reject/route.ts` are shared payment endpoints, a store `ADMIN` could confirm or reject another tenant's Till order.
- **Affected Shared Components:** `lib/payments/tillService.ts`, `app/api/payments/till/admin-confirm/route.ts`, `app/api/payments/till/reject/route.ts`, `app/api/payments/mpesatill/admin/route.ts`.
- **Ghuba Risk:** Medium — if Ghuba sellers or Ghuba admins use the Till manual verification workflow, adding a strict `companyId` equality check without allowing `SUPER_ADMIN` / `GHUBA_ADMIN` bypass could block legitimate Ghuba platform verification.
- **Proposed Isolated Solution (Requires Approval):** Add optional `expectedCompanyId?: string` parameter to `ReviewTillPaymentInput` / `RejectTillPaymentInput`. Enforce `order.companyId === expectedCompanyId` strictly when caller role is `ADMIN` (store-scoped), while preserving `SUPER_ADMIN` and `GHUBA_ADMIN` platform-wide verification privileges unchanged.
- **Required Tests if Approved:** Cross-tenant Till confirm/reject unit & API tests (Tenant A Admin vs Tenant B Order -> 403), plus `npm run test:ghuba-fulfillment` regression check.

### ADV-003: Shared `SEOService.generate` Invoked with `siteType: "GHUBA"` Inside Non-Ghuba Tenant Detail Pages
- **Label:** **ADVISORY ONLY — NOT IMPLEMENTED** (Ghuba side untouched; non-Ghuba tenant detail pages can be fixed in isolation without touching `lib/seo`)
- **Evidence:** `app/site/[slug]/automotive/listings/[id]/page.tsx` line 42 passes `siteType: "GHUBA"` inside `generateMetadata()`, causing tenant automotive pages to emit Ghuba-flavored metadata rather than `TENANT_STORE`.
- **Affected Components:** Tenant detail page `app/site/[slug]/automotive/listings/[id]/page.tsx` (isolated to non-Ghuba tenant route; `lib/seo` itself does NOT need modification).
- **Proposed Isolated Solution:** Update only the non-Ghuba tenant page's `generateMetadata()` call to `siteType: "TENANT_STORE"` with `tenant` metadata; leave `lib/seo` and all Ghuba callers untouched.
- **Required Tests if Approved:** `npm run test:seo` and `npm run test:theme-ecosystem`.

### ADV-004: Shared `middleware.ts` Admin API Role Gate Allows Any Dashboard User to Hit Unscoped `/api/admin/*` Routes
- **Label:** **ADVISORY ONLY — NOT IMPLEMENTED**
- **Evidence:** `middleware.ts` lines 177–191 checks `canAccessDashboard(apiToken)` for `/api/admin/*` routes, which permits any tenant `ADMIN` or `STAFF` through middleware. Endpoints that are NOT wrapped in `withApiHandler` with `SUPER_ADMIN` role enforcement (such as `app/api/admin/companies/route.ts`) then execute without tenant filtering, exposing up to 200 companies (including Ghuba-associated companies!).
- **Affected Shared Components:** `middleware.ts` (shared with Ghuba), `app/api/admin/companies/route.ts` (isolated fix possible without touching `middleware.ts`).
- **Proposed Isolated Solution:** Do **NOT** modify `middleware.ts` without Ghuba approval. Instead, wrap individual unscoped `/api/admin/*` handlers (like `app/api/admin/companies/route.ts`) in `withApiHandler(..., { allowedRoles: ["SUPER_ADMIN"] })` so tenant admins cannot enumerate platform companies, while keeping `middleware.ts` 100% untouched.
- **Required Tests if Approved:** `npm run test:route-access`, `npm run test:api-hardening`, and cross-tenant API negative tests.

### ADV-005: `app/api/events/checkout/route.ts` Imports `initiatePaystackPayment as initiateGhubaPayment`
- **Label:** **ADVISORY ONLY — NOT IMPLEMENTED**
- **Evidence:** `app/api/events/checkout/route.ts` line 12 imports `lib/payments/paystack.ts` for `paymentMethod === "ghuba"`.
- **Ghuba Risk:** Low if we only fix the unauthenticated `"cash"/"card"/"pos"` `PAID` bypass and `eventId`/`companyId` ticket validation inside `app/api/events/checkout/route.ts` without modifying `lib/payments/paystack.ts`.
- **Proposed Isolated Solution:** Restrict `case "cash" | "card" | "pos" | "in_person"` in `app/api/events/checkout/route.ts` to authenticated store staff (`ADMIN`/`STAFF`/`CASHIER`) belonging to the event's `companyId`, and validate `dbTicket.eventId === eventId` — without touching `lib/payments/paystack.ts`.
- **Required Tests if Approved:** Event checkout unauthenticated `cash` rejection test (must return 401/403), cross-event ticket injection test (must return 400/404), and `npm run test:ghuba-fulfillment`.

---

## 4. Pre-Implementation Safety Checklist for Future Repair Batches

Before any repair in Phase 4 is executed, the Lead Agent must verify:
1. Target file is NOT under `app/ghuba/**`, `app/site/[slug]/ghuba/**`, `components/site/layouts/GhubaLayout/**`, or `app/api/ghuba/**`.
2. Target file is NOT in the 22 shared Ghuba imports list (Section 2), OR if it is, explicit user approval has been granted and logged in this register.
3. No database migration, seed script, or bulk update touches any `Company` where `storeOrigin === "GHUBA"` or `slug` matches `/ghuba/i`.
