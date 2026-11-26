# THEME CERTIFICATION REPORT: `automotive@v1` — Premier Car Dealership & Motors (Layout 1)

**Date:** 2026-11-26  
**Business Category:** Automotive Showcase & Vehicle Discovery (`automotive`)  
**Audit Depth:** Extended  
**Shell Layout:** `components/site/layouts/AutomotiveLayout`  
**Live Test Store:** `/site/automotive` (Automotive)  
**Customer-Facing Score:** **79 / 100**  
**Administration Score:** **80 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Present vehicles professionally so buyers can discover, filter, inspect specs/mileage/condition, enquire, and schedule viewings or test drives (NOT a generic shopping cart).
- **Primary Customer Journey:** Landing -> Vehicle Categories/Search & Filters -> Vehicle Detail (Specs, Gallery, Condition, Mileage, Transmission, Fuel) -> Enquire / Schedule Test Drive or Viewing -> Dealer Confirmation -> Customer Enquiry History
- **Required Landing Elements:** Vehicle-led hero with CTA to inventory; Featured vehicles; Make/body-type categories; Dealer trust indicators & contact details
- **Required Listing / Catalogue:** Filterable vehicle inventory by make, model, year, price, mileage, transmission, fuel type, and condition with gallery cards and availability status.
- **Required Detail Page:** Full vehicle specs (year, mileage, transmission, fuel, engine, condition), multi-image gallery, price or price-on-request, save vehicle, dealer info, enquiry form, and test-drive/viewing booking CTA.
- **Required Transactions:** Vehicle enquiry submission, viewing request, and test-drive booking (generic cart NOT required).
- **Required Payments:** Optional deposit / reservation fee or N/A for enquiry-first dealership model.
- **Required Booking / Enrolment:** Test-drive and showroom viewing appointment scheduling with confirmation.
- **Required Content / Digital Delivery:** N/A (optional vehicle spec sheet / brochure download).
- **Required Customer Account:** Saved vehicles; Enquiry history; Scheduled test drives & viewings; Profile management
- **Expected Owner & Staff Operations:** Owner: Vehicle inventory CRUD & specs, Publication status (available/reserved/sold), Enquiries & leads management, Test-drive/viewing schedule, Salesperson assignment. Staff: Assigned leads follow-up, Test-drive check-in, Vehicle listing updates (role-scoped).

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/automotive`
- **HTTP Status:** `200` | **Page Title:** `Automotive — Official Storefront`
- **Hero Present:** `true` | **H1:** `LUXURY MEETS PERFORMANCE` | **CTA Links:** `40`
- **Images:** `8` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`24671ms`, FCP=`25430ms`, LCP=`26861ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `6` | **Failed Requests:** `0`
- **Unauthenticated `/admin/automotive` Guard:** `Pending/Timeout`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/automotive_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/automotive_v1-desktop.png)

**Observed Console Errors (Sample):**
- `React does not recognize the `%s` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `%s` instead. If you accidentally passed it from a parent component,`
- `React does not recognize the `%s` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `%s` instead. If you accidentally passed it from a parent component,`
- `React does not recognize the `%s` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `%s` instead. If you accidentally passed it from a parent component,`
- `React does not recognize the `%s` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `%s` instead. If you accidentally passed it from a parent component,`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 7 | HTTP 200, hero=true, runtimeCrash=false |
| Listings, catalogue & detail pages | 12 | 10 | 17 routes under `/site/[slug]/automotive`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Automotive Showcase & Vehicle Discovery benchmark |
| Transaction, booking, enrolment or access | 15 | 12 | Core backend wired |
| Payments & financial correctness | 10 | 7 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 6 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 4 | Mobile overflow=false, CLS=0 |
| **Total** | **100** | **79** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
- **Known Limitations:**
  - generateMetadata() on automotive/listings/[id]/page.tsx passes siteType: 'GHUBA' instead of 'TENANT_STORE'.
- **Acceptance Criteria:** Customer can discover a vehicle, inspect real DB specs, submit an enquiry or book a test drive, see it persisted in DB & profile, and dealer admin can manage it with strict tenant isolation.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/automotive`.
