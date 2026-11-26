# THEME CERTIFICATION REPORT: `public-speaking@v1` — Keynote Speaker & Author

**Date:** 2026-11-26  
**Business Category:** Public Speaking & Keynote Engagements (`public-speaking`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/PublicSpeakingLayout`  
**Live Test Store:** `/site/public-speaking` (Public Speaking)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **79 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Present authority credentials, advisory/speaking services, consultation packages, calendar booking, paid/deposit consultations, and client/engagement management (NOT reduced to a static portfolio).
- **Primary Customer Journey:** Landing -> Services/Topics/Programmes -> Consultation or Engagement Detail -> Book Slot or Submit Engagement Request -> Payment/Deposit (if paid) -> Confirmation & Client History
- **Required Landing Elements:** Authority hero & Book Consultation/Speaker CTA; Expertise/speaking topics or advisory services; Credentials, testimonials & past engagements; Contact & enquiry form
- **Required Listing / Catalogue:** Structured service/coaching packages, consultation types, or speaking topics with transparent pricing or request-quote options.
- **Required Detail Page:** Package/service deliverables, duration, advisor/speaker profile, availability/booking calendar, and enquiry/booking CTA.
- **Required Transactions:** Consultation booking, coaching programme enrolment, or speaking engagement request + invoicing.
- **Required Payments:** Server-verified consultation fee, deposit, or invoice payment.
- **Required Booking / Enrolment:** Calendar-based consultation scheduling or event engagement booking.
- **Required Content / Digital Delivery:** Booking confirmation, invoices/receipts, and permission-protected client resources/session notes.
- **Required Customer Account:** Booked consultations/engagements; Invoices & receipts; Shared resources/documents
- **Expected Owner & Staff Operations:** Owner: Services, packages & speaking topics CRUD, Calendar & availability, Leads/enquiries & client records, Invoices, payments & engagement history. Staff: Advisor/associate: assigned client engagements & schedules (confidentiality-scoped).

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/public-speaking` mapped in MongoDB (listings=2, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (26 files, buildUrl=true, placeholders=true).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 14 routes under `/site/[slug]/publicspeaking`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Public Speaking & Keynote Engagements benchmark |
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
- **Acceptance Criteria:** Customer can book a consultation or submit a structured engagement request; payment/booking persists to admin & customer account with strict confidentiality.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/public-speaking`.
