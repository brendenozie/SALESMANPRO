# THEME CERTIFICATION REPORT: `services@v1` — Professional Agency & Service Provider

**Date:** 2026-11-26  
**Business Category:** Service Providers & Field Operations (`service-provider`)  
**Audit Depth:** Extended  
**Shell Layout:** `components/site/layouts/ServicesLayout`  
**Live Test Store:** `/site/service-provider` (Service Provider)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **79 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Present bookable services, staff/provider profiles, real business-hour slot availability, conflict-free appointment booking, job cards, and payments.
- **Primary Customer Journey:** Landing -> Service Categories -> Service Detail -> Choose Provider, Date & Available Slot -> Book & Pay/Deposit -> Confirmation -> Booking History
- **Required Landing Elements:** Service-led hero & Book Now CTA; Service categories & starting prices; Staff/provider highlights or process steps; Business hours & location
- **Required Listing / Catalogue:** Categorized services with duration, pricing, add-ons, and provider availability.
- **Required Detail Page:** Service description, duration, price, add-ons, real-time available time slots (no double-booking), and booking checkout.
- **Required Transactions:** Appointment booking with server-side conflict check and optional deposit/payment.
- **Required Payments:** Deposit, full online payment, or pay-at-venue with server-side payment verification.
- **Required Booking / Enrolment:** Conflict-free slot booking validated against business hours, buffers, and staff schedules.
- **Required Content / Digital Delivery:** Booking confirmation, job card/receipt, and status notifications.
- **Required Customer Account:** Upcoming & past bookings; Reschedule/cancel; Receipts & service history
- **Expected Owner & Staff Operations:** Owner: Services, durations & add-ons CRUD, Staff/providers & working hours, Booking calendar & conflict rules, Job cards / garment processing stages, Queue/walk-ins & POS. Staff: Provider/barber/stylist: personal schedule, assigned bookings, job completion status.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/service-provider` mapped in MongoDB (listings=51, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (19 files, buildUrl=true, placeholders=true).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 16 routes under `/site/[slug]/service-provider`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Service Providers & Field Operations benchmark |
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
- **Acceptance Criteria:** Admin configures service & hours -> customer sees accurate slots -> conflicting booking is rejected -> booking persists to admin calendar & customer history.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/service-provider`.
