# THEME CERTIFICATION REPORT: `events@v1` — Event Ticketing & Experiences

**Date:** 2026-11-26  
**Business Category:** Events & Ticketing (`event-ticketing`)  
**Audit Depth:** Extended  
**Shell Layout:** `components/site/layouts/EventsLayout`  
**Live Test Store:** `/site/event-ticketing` (Event & Ticketing)  
**Customer-Facing Score:** **63 / 100**  
**Administration Score:** **58 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Showcase upcoming events, sell tiered tickets with capacity enforcement, verify payment server-side, issue unique QR tickets, and support staff check-in.
- **Primary Customer Journey:** Landing -> Upcoming Events Discovery -> Event Detail (Date, Venue, Ticket Tiers) -> Select Tickets & Attendee Info -> Verified Payment -> QR Ticket Issuance -> Account Ticket Retrieval -> Staff Check-In
- **Required Landing Elements:** Featured/upcoming events hero; Event categories & dates; Venue/online indicators; CTA to browse events/buy tickets
- **Required Listing / Catalogue:** Filterable upcoming events by category, date, price, and location with sold-out indicators.
- **Required Detail Page:** Event schedule, venue/online link, description, ticket tiers with prices & remaining capacity, capacity guard, and checkout CTA.
- **Required Transactions:** Ticket purchase with atomic capacity decrement, attendee records, and unique QR ticket code issuance.
- **Required Payments:** Server-verified M-Pesa/Paystack/Stripe/PayPal for paid tickets; free-ticket bypass for 0-cost tickets. Public callers MUST NOT be able to mark paid tickets as PAID via POS/cash.
- **Required Booking / Enrolment:** Ticket registration, capacity enforcement, and QR check-in validation.
- **Required Content / Digital Delivery:** Unique ticket reference + QR code retrievable in customer account and email/receipt.
- **Required Customer Account:** Issued tickets & QR codes; Order receipts; Upcoming/past attended events
- **Expected Owner & Staff Operations:** Owner: Event CRUD & publishing, Ticket tiers, pricing & capacity config, Attendee & registration list, QR check-in scanner, Sales & attendance reports. Staff: Door check-in & QR validation, POS box-office ticket sales (authenticated staff only).

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/event-ticketing`
- **HTTP Status:** `200` | **Page Title:** `Event & Ticketing — Official Storefront`
- **Hero Present:** `true` | **H1:** `Premium Live Events & Conferences` | **CTA Links:** `47`
- **Images:** `11` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`26578ms`, FCP=`29868ms`, LCP=`30525ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `6` | **Failed Requests:** `0`
- **Unauthenticated `/admin/event-ticketing` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Fevent-ticketing`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/events_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/events_v1-desktop.png)

**Observed Console Errors (Sample):**
- `A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up. This can happen if a SSR-ed Client Component used:  - A server/client branch `if (typeof windo`
- `Image is missing required "alt" property. Please add Alternative Text to describe the image for screen readers and search engines.`
- `Image is missing required "alt" property. Please add Alternative Text to describe the image for screen readers and search engines.`
- `Image is missing required "alt" property. Please add Alternative Text to describe the image for screen readers and search engines.`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 7 | HTTP 200, hero=true, runtimeCrash=false |
| Listings, catalogue & detail pages | 12 | 10 | 15 routes under `/site/[slug]/events`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 9 | Evaluated against Events & Ticketing benchmark |
| Transaction, booking, enrolment or access | 15 | 6 | BLOCKED by CRIT-001 |
| Payments & financial correctness | 10 | 3 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 4 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 4 | Mobile overflow=false, CLS=0 |
| **Total** | **100** | **63** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
  - CRIT-001 (P0): POST /api/events/checkout allows unauthenticated cash/pos to mark paid tickets PAID + unscoped ticketId.
  - CRIT-005 (P0): Broken adminSlug param & mass assignment in admin/company-events/[eventId] and company-check-in/[registrationId].
- **Known Limitations:**
  - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
  - P0 Payment Integrity Blocker: POST /api/events/checkout allows unauthenticated public callers to pass paymentMethod='cash'/'card'/'pos' and immediately mark tickets PAID; ticket lookup does not enforce eventId/companyId match.
- **Acceptance Criteria:** Admin creates & publishes event with ticket tiers; customer buys ticket with verified payment; capacity updates atomically; customer retrieves QR ticket; staff validates check-in.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/event-ticketing`.
