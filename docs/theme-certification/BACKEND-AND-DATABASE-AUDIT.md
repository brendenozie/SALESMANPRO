# SALESMANPRO — BACKEND & DATABASE AUDIT

**Date:** 2026-11-26  
**Database Engine:** MongoDB via Prisma (`@prisma/client@5.22.0`, `prisma/schema.prisma`)  
**Total API Routes Audited:** 1,479 total (`1,351` non-Ghuba + `128` Ghuba-tagged excluded)  
**Total Storefront Detail Pages Audited:** 66 non-Ghuba `[id]/page.tsx` routes  
**Total Companies in MongoDB:** 98 (`91` non-Ghuba, `7` Ghuba excluded)

---

## 1. End-to-End Architecture & Data Path Verification

| Layer | Observed Implementation | Verification Status |
|---|---|---|
| **Tenant Resolution** | `middleware.ts` + `lib/company-fetcher.ts` (`findCompanyCached(slug)`) | **Verified Working** — resolves `/site/[slug]` and custom domains cleanly |
| **Template Resolution** | `lib/website-builder/template-registry.ts` (`57` canonical templates, `327` aliases) | **Verified Working** — 40/40 integrity tests pass (`npm run test:theme-ecosystem`) |
| **Vertical Taxonomy Resolver** | `lib/vertical-dashboard-resolver.ts` | **Partial** — `company-portfolio@v1`, `company-portfolio-light@v1`, and `default-site@v1` fall through to `"uncategorized"` when resolved by template category/variant alone; `directory@v1` resolves to `"ecommerce"` |
| **Storefront Detail Pages (`66` routes)** | `app/site/[slug]/**/[id]/page.tsx` | **Verified Tenant-Scoped (66/66)** — all enforce `companyId: company.id` and strip `buyingPrice: 0`. **Defect:** `automotive/listings/[id]/page.tsx` line 42 passes `siteType: "GHUBA"` in `generateMetadata()` |
| **API Wrapper (`withApiHandler`)** | `lib/hooks/withApiHandler.ts` | **Strong where applied** (`752` routes enforce session checks, `1,104` reference `companyId`/`storeId`/`tenantId`), but critical unwrapped routes bypass it |
| **MongoDB Seed Coverage** | 55 of 56 non-Ghuba templates have live `Company` records | **Gap:** `saas@v1` has 0 stores; `media-entertainment`, `nonprofit-community`, `security-services`, `automotive-2`, `salon-spa-demo`, `school-portal-demo` have 0 listings/videos/events/bookings seeded |

---

## 2. Backend API Coverage & Security Posture by Business Vertical

| Business Vertical | Total API Routes | Wrapped in `withApiHandler` | Explicit Public (`requireAuth: false`) | Raw/Manual Auth Routes | Tenant-Scoped (`companyId`) | Flagged for Review |
|---|---:|---:|---:|---:|---:|---:|
| **School Management** | 191 | 175 | 1 | 11 | 166 | 8 |
| **Payments & Checkout** | 93 | 48 | 1 | 43 | 57 | 17 |
| **Courses & LMS** | 69 | 65 | 0 | 1 | 52 | 1 |
| **Property & Real Estate** | 68 | 63 | 2 | 3 | 61 | 3 |
| **Healthcare & Clinics** | 55 | 50 | 0 | 3 | 39 | 1 |
| **Events & Ticketing** | 43 | 33 | 1 | 8 | 34 | 7 |
| **Fitness & Wellness** | 43 | 35 | 0 | 3 | 35 | 3 |
| **Media & Entertainment** | 37 | 21 | 0 | 7 | 29 | 2 |
| **Bookings & Appointments** | 37 | 27 | 3 | 6 | 29 | 5 |
| **Logistics & Delivery** | 37 | 24 | 1 | 13 | 30 | 7 |
| **Nonprofit & Charity** | 29 | 21 | 0 | 3 | 28 | 2 |
| **Automotive** | 22 | 17 | 0 | 4 | 20 | 4 |
| **Travel & Tourism** | 19 | 13 | 0 | 2 | 18 | 1 |
| **Restaurant & Food** | 17 | 15 | 0 | 1 | 16 | 1 |

---

## 3. Confirmed Backend & Database Defects

1. **BROKEN ROUTE PARAMETER (`app/api/admin/courses/[id]/curriculum/route.ts`):**
   - Directory param is `[id]`, but handler reads `params?.courseId` -> always returns `400 Invalid ID format`. Also lacks `companyId` ownership check and caches `videoUrl` & `materials.fileUrl` under global key `course:curriculum:${courseId}`.
2. **BROKEN ROUTE PARAMETER + MASS ASSIGNMENT (`app/api/admin/company-events/[eventId]/route.ts` & `app/api/admin/company-check-in/[registrationId]/route.ts`):**
   - Both handlers destructure `adminSlug` from `context.params`, but their URL paths have NO `[adminSlug]` segment -> `adminSlug` is `undefined`. Furthermore, `company-events/[eventId]` spreads `...body` directly into `prisma.event.update({ data: { ...body } })`.
3. **UNSCOPED PLATFORM ENUMERATION (`app/api/admin/companies/route.ts`):**
   - Not wrapped in `withApiHandler` and lacks `SUPER_ADMIN` role enforcement. Any tenant `ADMIN` or `STAFF` who passes `middleware.ts` `canAccessDashboard` can fetch 200 other tenants' records.
4. **HARDCODED DEMO DATA FALLBACKS (`20` of `55` non-Ghuba layouts):**
   - Notably `MediaLayout/body/components/LatestVideosSection/index.tsx` lines 28–65 renders 4 hardcoded demo videos pointing to non-existent `/media/video/*` routes without `buildUrl()` whenever a store has 0 DB videos.
5. **REDIS FALLBACK WARNING:**
   - Local test run showed Upstash Redis connection quota/closed error (`[Redis] Upstash quota/connection issue. Disabling Redis operations for 5 minutes and falling back to in-memory`). In-memory fallback prevents crashes, but multi-instance cache invalidation is degraded when Redis is unavailable.
