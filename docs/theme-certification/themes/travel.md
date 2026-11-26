# THEME CERTIFICATION REPORT: `travel@v1` — Safari Expeditions & Travel Agency

**Date:** 2026-11-26  
**Business Category:** Travel, Tourism & Hospitality (`travel-tourism`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/TravelLayout`  
**Live Test Store:** `/site/travel-tourism` (Travel & Tourism)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **81 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Showcase destinations, safari/tour packages, itineraries, departure dates, and availability, supporting full reservation, deposit/full payment, and booking management.
- **Primary Customer Journey:** Landing -> Destinations & Tour Packages -> Package Detail (Itinerary, Dates, Pricing, Guest Count) -> Reserve Package -> Verified Payment -> Booking Confirmation & Itinerary
- **Required Landing Elements:** Destination-led hero & search; Featured tour packages; Top destinations; Trust/reviews & travel agent contact
- **Required Listing / Catalogue:** Filterable destinations and tour packages by duration, price, category, and departure dates.
- **Required Detail Page:** Day-by-day itinerary, inclusions/exclusions, departure dates, guest pricing, gallery, and Reserve/Book CTA.
- **Required Transactions:** Tour reservation with guest details, deposit or full payment, and booking confirmation.
- **Required Payments:** Server-verified deposit/full payment (e.g., Paystack/M-Pesa/Stripe) updating `amountPaid` & `balanceDue`.
- **Required Booking / Enrolment:** Departure date & guest count reservation.
- **Required Content / Digital Delivery:** Booking confirmation, itinerary voucher, and payment receipt.
- **Required Customer Account:** Reservations & payment balance; Itineraries; Cancellation/change requests
- **Expected Owner & Staff Operations:** Owner: Destinations & tour packages CRUD, Departures & availability, Customer reservations & payment tracking, Tour reviews & reports. Staff: Travel agent: reservation follow-up & itinerary coordination.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/travel-tourism` mapped in MongoDB (listings=68, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (18 files, buildUrl=true, placeholders=true).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 17 routes under `/site/[slug]/travel`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Travel, Tourism & Hospitality benchmark |
| Transaction, booking, enrolment or access | 15 | 12 | Core backend wired |
| Payments & financial correctness | 10 | 7 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 6 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 3 | Static overflow-x-clip verified |
| **Total** | **100** | **77** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
- **Known Limitations:**
  - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
- **Acceptance Criteria:** Admin creates package/departure -> appears on storefront -> customer reserves & pays -> verified payment confirms booking in DB & admin.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/travel-tourism`.
