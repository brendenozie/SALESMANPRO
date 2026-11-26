# THEME CERTIFICATION REPORT: `real-estate@v1` — Luxury Properties & Realty

**Date:** 2026-11-26  
**Business Category:** Real Estate & Property Discovery (`real-estate`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/RealEstateLayout`  
**Live Test Store:** `/site/real-estate` (Real Estate)  
**Customer-Facing Score:** **75 / 100**  
**Administration Score:** **80 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Showcase sale and rental properties with location, bedrooms/bathrooms, area, galleries, agent details, enquiries, and viewing scheduling (distinct from tenancy/property management).
- **Primary Customer Journey:** Landing -> Sale/Rent Search & Filters -> Property Detail (Gallery, Specs, Map/Location, Agent) -> Save Property / Submit Enquiry / Schedule Viewing -> Agent Follow-Up
- **Required Landing Elements:** Property search hero; Featured sale & rental properties; Property type categories; Agency credentials & contact
- **Required Listing / Catalogue:** Filterable listings by Sale/Rent, location, property type, bedrooms, bathrooms, and price range.
- **Required Detail Page:** Multi-photo gallery, bedrooms/bathrooms/area, amenities, location/map, agent profile, Save Property, Enquiry form, and Schedule Viewing.
- **Required Transactions:** Property enquiry, viewing/showing appointment request, and optional offer submission.
- **Required Payments:** N/A or optional reservation/application fee.
- **Required Booking / Enrolment:** Property viewing/showing scheduling with date/time confirmation.
- **Required Content / Digital Delivery:** Optional property brochure/floorplan download.
- **Required Customer Account:** Saved properties; Viewing appointments; Enquiry history
- **Expected Owner & Staff Operations:** Owner: Property listings CRUD & publish status, Agent management, Leads/enquiries & showings calendar, Offers & contracts. Staff: Agent: assigned listings, viewing schedules, lead follow-up.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/real-estate`
- **HTTP Status:** `200` | **Page Title:** `Real Estate — Official Storefront`
- **Hero Present:** `true` | **H1:** `Find Your Perfect Dream Property` | **CTA Links:** `66`
- **Images:** `26` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`12019ms`, FCP=`12565ms`, LCP=`13067ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `6` | **Failed Requests:** `0`
- **Unauthenticated `/admin/real-estate` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Freal-estate`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/real-estate_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/real-estate_v1-desktop.png)

**Observed Console Errors (Sample):**
- `A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up. This can happen if a SSR-ed Client Component used:  - A server/client branch `if (typeof windo`
- `Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.   Check the render method of `ForwardRef(motion.div)`.  It was passed a child from CategoriesSection`
- ``legacyBehavior` is deprecated and will be removed in a future release. A codemod is available to upgrade your components:  npx @next/codemod@latest new-link .  Learn more: https://nextjs.org/docs/app/building-your-appli`
- `%s: `key` is not a prop. Trying to access it will result in `undefined` being returned. If you need to access the same value within the child component, you should pass it as a different prop. (https://react.dev/link/spe`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 4 | HTTP 200, hero=true, runtimeCrash=true |
| Listings, catalogue & detail pages | 12 | 10 | 16 routes under `/site/[slug]/realestate`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Real Estate & Property Discovery benchmark |
| Transaction, booking, enrolment or access | 15 | 12 | Core backend wired |
| Payments & financial correctness | 10 | 7 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 6 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 3 | Mobile overflow=false, CLS=0 |
| **Total** | **100** | **75** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
  - RUNTIME-ERR: Live Playwright walkthrough detected client runtime exception on /site/real-estate.
- **Known Limitations:**
  - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
- **Acceptance Criteria:** Customer filters sale/rent properties, opens real DB detail page, schedules a viewing or submits an enquiry, and admin/agent sees it scoped to their tenant.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/real-estate`.
