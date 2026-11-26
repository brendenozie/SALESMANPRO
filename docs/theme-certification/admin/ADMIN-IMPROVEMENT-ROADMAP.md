# SALESMANPRO — ADMINISTRATION IMPROVEMENT ROADMAP

**Date:** 2026-11-26  
**Status:** Baseline Approved Planning — Ready for Controlled Phase 4 Execution (Pending User Go-Ahead)  
**Ghuba Exclusion:** Strictly enforced; zero Ghuba admin routes or shared Ghuba components will be altered without separate approval.

| Priority | Batch | Target Deliverable | Affected Themes | Verification Gate |
|---|---|---|---|---|
| **P0** | Batch 1A | Fix `CRIT-002` (`GET /api/admin/companies`), `CRIT-003` (`admin/dashboard/parent/[slug]`), `CRIT-005` (`admin/courses/[id]/curriculum`, `company-events/[eventId]`, `company-check-in/[registrationId]`) | All 56 non-Ghuba themes, School, Courses, Events | Automated cross-tenant negative API suite + `npm run test:route-access` |
| **P0** | Batch 1B | Fix `CRIT-001` (`POST /api/events/checkout` staff-only POS & `eventId`/`companyId` ticket guard) | `events@v1` | Unauthenticated `cash` -> `401`; cross-event ticket -> `400` |
| **P0 (Advisory)** | Batch 1C (Needs Approval) | `ADV-002` (`TillPaymentService` tenant ownership guard for store `ADMIN` while preserving `SUPER_ADMIN`/`GHUBA_ADMIN`) | All Till-enabled themes | Cross-tenant Till test + `npm run test:ghuba-fulfillment` |
| **P1** | Batch 2A | Reconcile all 117 dead sidebar links (`53` unique paths) in `constant/CATEGORY_MENUS.ts` & link valuable orphaned admin pages | SaaS, School, Events, Services, Bookings, Portfolio, Media | `audit_admin_menus.ts` reports `0` dead links |
| **P1** | Batch 2B | Fix `resolveVerticalTaxonomy()` for `company-portfolio@v1`, `company-portfolio-light@v1`, `directory@v1`, `default-site@v1` | Corporate, Directory, Default | `npm run test:theme-ecosystem` + vertical resolver unit test |
| **P1** | Batch 2C | Media storefront/admin parity (`LatestVideosSection` DB-first + short-form `/feed` integration + paywall playback) | `media@v1` | End-to-end admin upload -> public play -> paid gate test |
| **P2** | Batch 3 | Seed missing staging stores (`saas@v1`, `media-entertainment`, `nonprofit-community`, `school-portal-demo`), fix `automotive/listings/[id]` `siteType: "GHUBA"` SEO leak, clean hardcoded placeholders in 20 layouts | Multiple verticals | Re-run Playwright full 56-theme certification suite |
