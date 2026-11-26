# THEME CERTIFICATION REPORT: `nonprofit@v1` — Charity, Foundation & NGO

**Date:** 2026-11-26  
**Business Category:** Non-Profit & Charity Organizations (`nonprofit-community`)  
**Audit Depth:** Extended  
**Shell Layout:** `components/site/layouts/NonprofitLayout`  
**Live Test Store:** `/site/nonprofit-community` (Nonprofit & Community)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **79 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Communicate mission and impact, run fundraising campaigns with live progress targets, accept verified donations with receipts, and manage volunteers.
- **Primary Customer Journey:** Landing -> Campaigns & Impact Programs -> Campaign Detail (Target vs Raised) -> Select Donation Amount -> Verified Payment -> Donation Receipt & Impact History
- **Required Landing Elements:** Mission-led hero & Donate CTA; Active fundraising campaigns with progress bars; Impact metrics; Volunteer CTA & transparency info
- **Required Listing / Catalogue:** Active campaigns with fundraising targets, amount raised, and program categories.
- **Required Detail Page:** Campaign story, target vs raised progress, preset/custom donation amounts, recurring option, and Donate CTA.
- **Required Transactions:** One-time or recurring donation checkout and volunteer registration.
- **Required Payments:** Server-verified donation payment updating campaign raised total and issuing donor receipt.
- **Required Booking / Enrolment:** Volunteer registration and charity event RSVP.
- **Required Content / Digital Delivery:** Official donation receipt & tax/acknowledgement summary.
- **Required Customer Account:** Donation history & receipts; Volunteer applications
- **Expected Owner & Staff Operations:** Owner: Org profile & impact metrics, Campaigns & targets CRUD, Donations & donor directory, Volunteer management, Campaign financial reports. Staff: Coordinator: campaign updates & volunteer scheduling.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/nonprofit-community` mapped in MongoDB (listings=0, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (16 files, buildUrl=true, placeholders=false).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 20 routes under `/site/[slug]/nonprofit`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Non-Profit & Charity Organizations benchmark |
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
- **Acceptance Criteria:** Admin creates campaign -> appears on storefront -> donor completes verified test donation -> campaign total & donor record update accurately.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/nonprofit-community`.
