# SALESMANPRO — ADMIN-TO-FRONTEND DATA PARITY AUDIT

**Date:** 2026-11-26  
**Scope:** End-to-end verification of `Admin Configuration -> API Validation -> MongoDB Persistence -> Cache Revalidation -> Public Storefront Display -> Customer Transaction -> Admin Reporting`.

---

## 1. Vertical Parity Matrix

| Vertical | Create / Edit Persistence | Publish / Unpublish Visibility | Price / Availability Parity | Transaction -> Admin Reporting Parity | Parity Status |
|---|---|---|---|---|---|
| **Standard E-Commerce (22 themes)** | Real MongoDB (`Product`, `MarketplaceListings`) + 1-step private S3 digital upload | `isPublished` / `status` respected; `draftConfig` excluded from public SSR (`test:theme-ecosystem` F3) | Authoritative DB prices & digital-only shipping bypass | Orders persist to `CustomerOrder` & `Payment` | **STRONG** (shared Till tenant gate advisory `CRIT-004`) |
| **Automotive Showcase (2 themes)** | Real MongoDB (`MarketplaceListings`) | Tenant-scoped `companyId: company.id` | `buyingPrice` stripped; `generateMetadata()` leaks `siteType: "GHUBA"` | Inquiries & Showings saved to DB | **GOOD** (SEO metadata fix needed) |
| **Events & Ticketing** | `Event` & `EventTicket` models exist, but `admin/company-events/[eventId]` has broken `adminSlug` param | Event cards display on storefront | Atomic `quantitySold` increment on checkout, but ticket lookup misses `eventId`/`companyId` check | **BROKEN/BLOCKED:** Unauthenticated `cash`/`pos` marks tickets `PAID`; `company-check-in/[registrationId]` has broken `adminSlug` param | **BLOCKED (P0)** |
| **Courses & Academies (3 themes)** | Course CRUD & LMS enrollment/checkout persisted | `course.status !== "PUBLISHED"` blocks student enrollment | Server-authoritative `course.price` + Unified Benefits Engine | **PARTIAL:** `admin/courses/[id]/curriculum` returns `400` (`params.courseId` mismatch) | **BLOCKED (P0)** |
| **Schools (`school@v1`)** | 191 school APIs (`Student`, `Parent`, `ClassSchedule`, `Attendance`, `Grade`, `FeeStructure`) | Public storefront shares `CoursesLayout` instead of school portal | Fee & academic models persisted | **BLOCKED (P0):** `admin/dashboard/parent/[slug]` IDOR exposes any parent's children; dead sidebar links (`/transport`, `/library`, `/hostel`) | **BLOCKED (P0)** |
| **Media & Entertainment (`media@v1`)** | `/api/media/assets` strictly tenant-scoped | **BROKEN PARITY:** When 0 videos exist, `LatestVideosSection` renders hardcoded demo videos with dead `/media/video/*` links | Missing storefront paid-video paywall checkout parity | Short-form reels exist at `/site/[slug]/feed` but not linked in `MediaLayout` | **PARTIAL (P1)** |
| **Healthcare & Clinics (`healthcare@v1`)** | `Doctor`, `Service`, `Appointment` persisted | Active services & doctors displayed | `GET /api/site/[slug]/healthcare/booking` excludes booked slots in real time | Patient & doctor portals separated | **GOOD** |
| **Restaurants (`restaurant@v1`)** | Menu, tables, areas, reservations, ingredients, recipes | Menu & reservations reflected | Item availability & modifiers supported | Kitchen/POS/order tracking wired | **GOOD** |
| **Travel & Tourism (`travel@v1`)** | `Destination`, `TourPackage`, `TourDeparture`, `Booking` | Destinations & packages displayed (`useEditableContent` wired) | Server-verified Paystack updates `amountPaid` & `balanceDue` | Audit log persisted on `Booking` | **GOOD** |
| **Service Providers / Bookings / Barbershop / Salon / Drycleaning** | `ServiceBooking`, `ServiceJobCard`, `StaffSchedule` | Vertical-specific storefronts rendered | `calculateServiceAvailability()` prevents double-booking | Job cards & staff schedules wired; minor dead `*-transport-vehicles` sidebar links | **GOOD** |
| **Real Estate & Property Management** | Distinct verticals (`real-estate` vs `property-management`) | Tenant-scoped detail pages | Sale/rent & unit pricing persisted | Enquiries, showings, leases & maintenance separated | **GOOD** |
| **Nonprofit (`nonprofit@v1`)** | `Campaign`, `Donation`, `NonprofitOrgProfile` | Mission & impact layout | 28/29 APIs tenant-scoped | Demo store `nonprofit-community` has 0 seeded campaigns (parity not visually verifiable yet) | **PARTIAL (Seed Gap)** |
| **SaaS (`saas@v1`)** | `SaaSLayout` exists | 0 seeded stores in MongoDB | 9 dead `/admin/[slug]/saas-*` sidebar links | Admin modules not implemented | **INCOMPLETE (P1)** |
