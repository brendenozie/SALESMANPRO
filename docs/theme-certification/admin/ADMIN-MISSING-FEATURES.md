# SALESMANPRO — MISSING & INCOMPLETE ADMINISTRATION FEATURES

**Date:** 2026-11-26  
**Scope:** Concrete, verifiable specifications of missing or broken admin capabilities discovered during the baseline audit.

---

## 1. SaaS Platform Administration Suite (`saas@v1`)
- **Current Behaviour:** `CATEGORY_MENUS.ts` links to 9 routes (`/admin/[slug]/saas-settings`, `saas-analytics`, `saas-reports`, `saas-support`, `saas-announcements`, `saas-content`, `saas-api-keys`, `saas-audit-log`, `saas-status`) that return HTTP 404.
- **Expected Business Responsibility:** A SaaS platform operator must manage subscription plans, API keys, tenant usage analytics, status/incidents, support tickets, and audit logs.
- **Required Changes:** Implement missing SaaS admin pages or remap to existing shared admin modules (`store-settings`, `store-analytics`, `store-support`, `store-announcements`) and seed a demo SaaS tenant.
- **Acceptance Criteria:** Zero 404 links in SaaS sidebar; SaaS owner can configure plans & announcements and see them live on `/site/saas-demo`.

## 2. School Management Sidebar Route Mapping (`school@v1`)
- **Current Behaviour:** Sidebar links `/admin/[slug]/transport`, `/library`, `/hostel`, `/staff`, `/reports` return HTTP 404, even though 191 school backend APIs and `/store-transport-*` / `/store-library*` pages exist under different slugs.
- **Expected Business Responsibility:** School administrators must reach transport, library, hostel, staff, and reports directly from the School Management sidebar, with strict role scoping for teachers, parents, and students.
- **Required Changes:** Reconcile `CATEGORY_MENUS.ts` hrefs to the real implemented `/admin/[slug]/*` paths and fix `GET /api/admin/dashboard/parent/[slug]` IDOR (`CRIT-003`).
- **Acceptance Criteria:** 100% of School sidebar links resolve to HTTP 200; Parent A cannot access Parent B's children.

## 3. Event Administration & Door Check-In (`events@v1`)
- **Current Behaviour:** `PUT/DELETE /api/admin/company-events/[eventId]` and `PUT /api/admin/company-check-in/[registrationId]` destructure undefined `params.adminSlug`; sidebar link `/admin/[slug]/organizers` is 404; public `POST /api/events/checkout` allows unauthenticated `cash` to mark paid tickets `PAID`.
- **Expected Business Responsibility:** An event administrator must create/edit events, configure ticket categories/prices/capacities, publish events, view paid registrations, validate attendee QR check-in, and export attendee reports — with tickets issued as `PAID` only after verified payment or authenticated staff POS collection.
- **Required Changes:** Fix `CRIT-001` & `CRIT-005` and reconcile `/organizers` nav link.
- **Acceptance Criteria:** Complete admin-create -> customer-pay -> QR-issue -> staff-check-in lifecycle passes with tenant isolation.

## 4. Course Curriculum Editor (`courses@v1`, `courses-2@v1`, `courses-3@v1`)
- **Current Behaviour:** `GET /api/admin/courses/[id]/curriculum` reads `params.courseId` instead of `params.id` (returns `400`) and lacks `companyId` scoping.
- **Expected Business Responsibility:** Course administrators and instructors must load, edit, and publish curriculum modules, lessons, videos, and handouts scoped strictly to their academy.
- **Required Changes:** Fix `params.id` extraction, enforce `companyId` ownership, and scope cache key by `tenant:${companyId}:course:curriculum:${id}`.

## 5. Media & Short-Form Publishing Parity (`media@v1`)
- **Current Behaviour:** `/admin/[slug]/media` sidebar link is 404; `MediaLayout` falls back to hardcoded demo videos with dead `/media/video/*` links when a store has 0 videos; short-form reels live separately at `/site/[slug]/feed`.
- **Expected Business Responsibility:** Media owners must upload/publish videos, audio, articles, and short-form reels with free vs paid access rules, and see them appear immediately on the public `MediaLayout` storefront with paywall enforcement.
- **Required Changes:** Wire sidebar link to real media manager route, remove dead demo fallbacks in `LatestVideosSection`, integrate short-form reel feed entry, and enforce entitlement check on paid video playback.

## 6. Corporate Portfolio & Directory Vertical Resolver (`company-portfolio@v1`, `company-portfolio-light@v1`, `directory@v1`)
- **Current Behaviour:** `resolveVerticalTaxonomy()` returns `"uncategorized"` for corporate portfolio templates and `"ecommerce"` for `directory@v1`.
- **Expected Business Responsibility:** Corporate portfolio and directory owners must land on tailored dashboards managing projects, case studies, departments, directory listings, and leads — not generic uncategorized/ecommerce fallbacks.
