# THEME CERTIFICATION REPORT: `company-portfolio-light@v1` — Corporate Enterprise Portfolio (Light)

**Date:** 2026-11-26  
**Business Category:** Corporate Enterprise Portfolio (Light) (`uncategorized`)  
**Audit Depth:** Standard+  
**Shell Layout:** `components/site/layouts/CompanyPortfolioLightLayout`  
**Live Test Store:** `/site/aura-precious-metals-limited-light` (Aura Precious Metals Limited Light)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **72 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Deliver a specialized Corporate Enterprise Portfolio (Light) storefront focused on professional identity, service/project/solution discovery, lead capture, and structured enquiries.
- **Primary Customer Journey:** Landing -> Services / Projects / Listings Discovery -> Detail View -> Enquiry / Quote / Demo Request -> Confirmation & Admin Lead Follow-Up
- **Required Landing Elements:** Brand-aligned hero & primary CTA; Core services/projects/features showcase; Credibility indicators (clients, stats, testimonials); Contact & lead capture
- **Required Listing / Catalogue:** Structured showcase of projects, services, case studies, or directory entries with filtering/search.
- **Required Detail Page:** Detailed project/service/listing view with deliverables, gallery/specs, and direct enquiry or quote CTA.
- **Required Transactions:** Structured enquiry, quote request, or demo/consultation request (ecommerce cart optional/N/A).
- **Required Payments:** N/A or invoice-based.
- **Required Booking / Enrolment:** Optional discovery call / security assessment booking.
- **Required Content / Digital Delivery:** Case study/company profile downloads or SaaS onboarding.
- **Required Customer Account:** Submitted enquiries/requests; Profile & saved items
- **Expected Owner & Staff Operations:** Owner: Brand profile, hero & page content, Services/projects/case studies CRUD, Enquiries/leads CRM, Blog/news & SEO settings. Staff: Sales/account manager: lead follow-up & proposals.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/aura-precious-metals-limited-light` mapped in MongoDB (listings=0, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (19 files, buildUrl=true, placeholders=true).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 16 routes under `/site/[slug]/companyprofilelight`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Corporate Enterprise Portfolio (Light) benchmark |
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
  - resolveVerticalTaxonomy() falls through to 'uncategorized' when invoked with template category/variant.
- **Acceptance Criteria:** Storefront displays real DB company profile & offerings; customer submits real DB-persisted enquiry (no fake alert/setTimeout); admin receives & manages lead.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/aura-precious-metals-limited-light`.
