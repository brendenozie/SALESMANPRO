# THEME CERTIFICATION REPORT: `property-management@v1` — Property Asset & Tenancy Management

**Date:** 2026-11-26  
**Business Category:** Property Management & Tenancy Operations (`property-management`)  
**Audit Depth:** Very Extensive  
**Shell Layout:** `components/site/layouts/PropertyManagementLayout`  
**Live Test Store:** `/site/property-management` (Property Management)  
**Customer-Facing Score:** **79 / 100**  
**Administration Score:** **80 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Manage buildings, units, landlords/owners, tenants, leases, rent schedules, invoices, rent payments, arrears, and maintenance requests (distinct from brokerage listings).
- **Primary Customer Journey:** Public Vacancy & Management Portal -> Unit/Property Inquiry or Tenant Portal Login -> Lease Details, Rent Invoices, Rent Payment, Maintenance Ticket Submission -> Admin Lease/Rent/Maintenance Management
- **Required Landing Elements:** Property management hero; Available rental units; Owner/landlord management services; Tenant portal login & contact
- **Required Listing / Catalogue:** Available units with monthly rent, deposit, unit specs, building info, and vacancy status.
- **Required Detail Page:** Unit specs, lease terms, rent/deposit breakdown, viewing/application CTA, and property manager contact.
- **Required Transactions:** Tenancy application, monthly rent invoicing, rent payment & receipt, maintenance request lifecycle.
- **Required Payments:** Server-verified rent & deposit payments reconciled against tenant lease ledger.
- **Required Booking / Enrolment:** Unit viewing and lease onboarding.
- **Required Content / Digital Delivery:** Lease agreements, rent statements, and payment receipts.
- **Required Customer Account:** Active lease details; Rent invoices & payment history; Arrears balance; Maintenance requests & status
- **Expected Owner & Staff Operations:** Owner: Buildings & units CRUD, Tenants & leases management, Rent schedules, invoices & arrears, Maintenance tickets & inspections, Occupancy & owner reports. Staff: Caretaker/technician: assigned maintenance jobs, Property officer: inspections & tenant onboarding.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/property-management`
- **HTTP Status:** `200` | **Page Title:** `Property Management — Official Storefront`
- **Hero Present:** `true` | **H1:** `Find Your Perfect Dream Property` | **CTA Links:** `36`
- **Images:** `4` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`4925ms`, FCP=`5278ms`, LCP=`5728ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `4` | **Failed Requests:** `0`
- **Unauthenticated `/admin/property-management` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Fproperty-management`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/property-management_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/property-management_v1-desktop.png)

**Observed Console Errors (Sample):**
- `A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up. This can happen if a SSR-ed Client Component used:  - A server/client branch `if (typeof windo`
- ``legacyBehavior` is deprecated and will be removed in a future release. A codemod is available to upgrade your components:  npx @next/codemod@latest new-link .  Learn more: https://nextjs.org/docs/app/building-your-appli`
- `%s: `key` is not a prop. Trying to access it will result in `undefined` being returned. If you need to access the same value within the child component, you should pass it as a different prop. (https://react.dev/link/spe`
- `A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up. This can happen if a SSR-ed Client Component used:  - A server/client branch `if (typeof windo`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 7 | HTTP 200, hero=true, runtimeCrash=false |
| Listings, catalogue & detail pages | 12 | 10 | 16 routes under `/site/[slug]/propertymanagement`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Property Management & Tenancy Operations benchmark |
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
  - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
- **Acceptance Criteria:** Admin configures units/tenants/leases/rent; vacant units reflect on public storefront; tenant can pay rent/log maintenance; strict tenant isolation.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/property-management`.
