# THEME CERTIFICATION REPORT: `fitness@v1` — Gym, Fitness & Personal Training

**Date:** 2026-11-26  
**Business Category:** Gyms, Fitness & Wellness (`fitness-wellness`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/FitnessLayout`  
**Live Test Store:** `/site/fitness-wellness` (Fitness & Wellness)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **81 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Sell gym memberships, personal training packages, and class bookings with membership activation/expiry, trainer schedules, and attendance tracking.
- **Primary Customer Journey:** Landing -> Membership Plans / Classes / Trainers -> Plan or Class Detail -> Join / Book -> Verified Payment -> Active Membership & Class Schedule in Account
- **Required Landing Elements:** Fitness hero & Join CTA; Membership plans & pricing; Class schedule highlights; Trainers & studio facilities
- **Required Listing / Catalogue:** Membership tiers (duration, perks, price), fitness classes with capacity, and trainer profiles.
- **Required Detail Page:** Plan/class details, duration, trainer, schedule, capacity, and Join / Book CTA.
- **Required Transactions:** Membership sign-up/renewal, class booking, and optional fitness shop purchase.
- **Required Payments:** Server-verified payment activating membership entitlement and expiry date.
- **Required Booking / Enrolment:** Membership activation and class slot reservation with capacity limits.
- **Required Content / Digital Delivery:** Membership confirmation, pass/check-in reference, and receipts.
- **Required Customer Account:** Active membership & expiry date; Booked classes; Payment receipts & renewal
- **Expected Owner & Staff Operations:** Owner: Membership plans & pricing, Class schedules & capacity, Trainers & staff schedules, Member directory, attendance & expiry reminders, Revenue reports. Staff: Trainer: assigned classes & member attendance, Front desk: member check-in.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/fitness-wellness` mapped in MongoDB (listings=1, products=0, orders=1); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (25 files, buildUrl=true, placeholders=false).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 20 routes under `/site/[slug]/fitness`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Gyms, Fitness & Wellness benchmark |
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
  - None beyond platform-level P0s.
- **Acceptance Criteria:** Customer joins membership -> verified payment activates membership -> admin sees active member & expiry -> customer sees status in profile.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/fitness-wellness`.
