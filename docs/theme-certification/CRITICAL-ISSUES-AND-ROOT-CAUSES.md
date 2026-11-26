# SALESMANPRO — CRITICAL ISSUES & ROOT CAUSES REGISTER

**Date:** 2026-11-26  
**Classification:** P0 (Critical / Certification Blockers), P1 (Major), P2 (Important), P3 (Improvement)  
**Ghuba Safety:** Zero Ghuba files modified. Shared Ghuba items marked **ADVISORY ONLY**.

---

## P0 — Critical Certification Blockers

| ID | Issue | Root Cause | Affected Themes | Ghuba Impact |
|---|---|---|---|---|
| **CRIT-001** | Unauthenticated public callers can mark paid event tickets `PAID` via `paymentMethod: "cash"/"pos"` and inject cross-event `ticketId`s | `app/api/events/checkout/route.ts` sets `requireAuth: false`, marks `PAID` on cash/pos without verifying authenticated store staff, and queries `eventTicket` without `eventId`/`companyId` | `events@v1` | Isolated (no `lib/payments/paystack.ts` change) |
| **CRIT-002** | Any tenant `ADMIN` or `STAFF` can enumerate 200 other tenants' company records via `GET /api/admin/companies` | `app/api/admin/companies/route.ts` omits `withApiHandler(..., { allowedRoles: ["SUPER_ADMIN"] })`; `middleware.ts` only checks `canAccessDashboard` | All 56 non-Ghuba themes | Isolated (`ADV-004`) |
| **CRIT-003** | Any authenticated dashboard user can read any parent's children's grades, attendance, and live classroom via `GET /api/admin/dashboard/parent/[slug]?userId=...` | `app/api/admin/dashboard/parent/[slug]/route.ts` trusts query param `userId` without verifying session user ownership or tenant `companyId` | `school@v1` | None |
| **CRIT-004** | Tenant A `ADMIN` can confirm or reject Tenant B's M-Pesa Till payment orders | `lib/payments/tillService.ts` (`adminConfirmPayment`, `rejectPayment`) queries `customerOrder` by `id` alone without checking `order.companyId === admin.companyId` | All themes using Till payments | **SHARED — ADVISORY ONLY (`ADV-002`)** |
| **CRIT-005** | Broken `params.courseId` / `params.adminSlug` + unscoped curriculum & event mass assignment | `admin/courses/[id]/curriculum` reads `params.courseId` (400) & omits `companyId`; `admin/company-events/[eventId]` & `company-check-in/[registrationId]` read undefined `adminSlug` and spread `...body` into Prisma update | `courses@v1`, `courses-2@v1`, `courses-3@v1`, `events@v1` | None |

---

## P1 — Major Functional & Operational Defects

| ID | Issue | Root Cause | Affected Themes |
|---|---|---|---|
| **MAJ-001** | **117 dead sidebar links** across **53 unique non-existent `/admin/[slug]/*` paths** (e.g., `saas-*`, `transport`, `library`, `hostel`, `reports`, `media`, `organizers`, `service-transport-vehicles`) | `constant/CATEGORY_MENUS.ts` references legacy/planned route slugs that have no `app/admin/[slug]/*/page.tsx` implementation | SaaS, School, Events, Services, Bookings, Portfolio, Media, Multiple Verticals |
| **MAJ-002** | `MediaLayout` renders hardcoded demo videos with dead `/media/video/*` links (missing `buildUrl()`) when store has 0 DB videos; short-form reels are isolated at `/site/[slug]/feed` instead of integrated | `components/site/layouts/MediaLayout/body/components/LatestVideosSection/index.tsx` lines 28–65 | `media@v1` |
| **MAJ-003** | `school@v1` shares `CoursesLayout` storefront shell instead of a dedicated institutional school portal shell | `lib/website-builder/registry/education.ts` maps `school@v1` to `shellLayout: "CoursesLayout"` | `school@v1` |
| **MAJ-004** | `saas@v1` has 0 seeded stores in MongoDB and 9 dead `/admin/[slug]/saas-*` admin links | Missing demo tenant seed and unimplemented SaaS admin pages | `saas@v1` |
| **MAJ-005** | `resolveVerticalTaxonomy()` returns `"uncategorized"` for `company-portfolio@v1`, `company-portfolio-light@v1`, and `default-site@v1`, and maps `directory@v1` to `"ecommerce"` | `lib/vertical-dashboard-resolver.ts` missing explicit category/template cases for `"corporate"` / `"directory"` | `company-portfolio@v1`, `company-portfolio-light@v1`, `directory@v1`, `default-site@v1` |

---

## P2 — Important Quality, SEO & Usability Defects

| ID | Issue | Root Cause | Affected Themes |
|---|---|---|---|
| **IMP-001** | `automotive/listings/[id]/page.tsx` line 42 passes `siteType: "GHUBA"` in `generateMetadata()` | Copy-paste from Ghuba vehicle SEO generator | `automotive@v1`, `automotive-2@v1` |
| **IMP-002** | 20 of 55 non-Ghuba layouts still contain hardcoded placeholder strings (`example.com`, `Lorem ipsum`, demo names) | Uncleaned static fallback copy in layout subcomponents | 20 layouts (documented in per-theme reports) |
| **IMP-003** | 119 `/admin/[slug]/*` page routes exist on disk but are orphaned (unlinked in `CATEGORY_MENUS.ts`) | Route consolidation left unreachable admin modules | Multiple verticals |
| **IMP-004** | Multiple live demo stores have 0 seeded domain records (`media-entertainment`, `nonprofit-community`, `security-services`, `automotive-2`, `salon-spa-demo`, `school-portal-demo`), limiting customer journey verification to empty states | Incomplete staging seed coverage | 6+ vertical demo stores |

---

## P3 — Performance & Optimization

| ID | Issue | Root Cause | Affected Themes |
|---|---|---|---|
| **OPT-001** | High CLS (`0.477` observed on `ecommerce-agrovet@v1`) and slow cold TTFB/LCP in dev mode due to monolithic `/site/[slug]` layout bundle (7,568 modules compiled on first hit) | Dynamic/static imports of 56 layout shells inside `/site/[slug]` and hero images without explicit aspect-ratio reservations | All 56 non-Ghuba themes |
| **OPT-002** | Upstash Redis quota/connection errors trigger 5-minute in-memory fallback | External Redis credential/quota limit in local environment | Platform-wide |

---

## Stage 6 Resolution Ledger (2026-11-26)

| ID | Severity | Resolution Status | Verification |
|---|---|---|---|
| `CRIT-001` | P0 | **RESOLVED & DEPLOYED** | Staff RBAC + `companyId` ticket scoping (`H1`, live prod `HTTP 400/401`) |
| `CRIT-002` | P0 | **RESOLVED & DEPLOYED** | `withApiHandler` + `SUPER_ADMIN`/`GHUBA_ADMIN` (`H2`, `H9`, live prod `HTTP 401`) |
| `CRIT-003` | P0 | **RESOLVED & DEPLOYED** | Parent `[slug]` tenant + self-ownership check (`H2`, live prod `HTTP 401`) |
| `CRIT-004` / `ADV-002` | P0 | **RESOLVED WITH EXPLICIT APPROVAL** | Optional `expectedCompanyId` on `TillPaymentService` (`H11`, `test:ghuba-fulfillment` 12/12) |
| `CRIT-005` + `H8`–`H12` | P0 | **RESOLVED & DEPLOYED** | Allowlisted Zod updates + `resolveAuthorizedCompany` across admin `[id]` routes; `/api/shop/events/pay` `410 Gone` |
| `RUNTIME-001` | P1 | **RESOLVED & DEPLOYED** | Fixed `PromoSection` `idx` crash; 56/56 live prod themes report `0 pageErr` |
| `REP-006` | P1 | **RESOLVED & DEPLOYED** | 117 -> 0 dead sidebar links in `CATEGORY_MENUS.ts` (`H6`) + dedicated `Salon & Spa` menu |
| `MAJ-003` | P2 | **RESOLVED & DEPLOYED** | Dedicated `SchoolLayout` + `SchoolSite` (`H13`, live on `educational-online-courses.salesmanpro.store`) |
