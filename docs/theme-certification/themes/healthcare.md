# THEME CERTIFICATION REPORT: `healthcare@v1` — Medical Clinic & Health Center

**Date:** 2026-11-26  
**Business Category:** Healthcare & Clinics (`healthcare-clinics`)  
**Audit Depth:** Very Extensive  
**Shell Layout:** `components/site/layouts/HealthcareLayout`  
**Live Test Store:** `/site/healthcare-clinics` (Healthcare & Clinics)  
**Customer-Facing Score:** **79 / 100**  
**Administration Score:** **81 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Enable patients to discover clinic departments, services, and doctors, book conflict-free appointments, and access strictly privacy-protected patient records and billing.
- **Primary Customer Journey:** Landing -> Departments/Doctors/Services -> Select Practitioner & Available Slot -> Book Appointment -> Confirmation -> Patient Portal (Appointments, Invoices, Prescriptions)
- **Required Landing Elements:** Clinic identity & emergency/contact info; Departments & medical services; Featured doctors/practitioners; Book Appointment CTA
- **Required Listing / Catalogue:** Clinic services and active doctors with specialties, consultation fees, and real-time slot availability.
- **Required Detail Page:** Doctor/service details, duration, consultation fee, available time slots excluding booked slots, and booking form.
- **Required Transactions:** Appointment booking, consultation billing/invoicing, and payment.
- **Required Payments:** Optional consultation deposit or clinic billing payment verification.
- **Required Booking / Enrolment:** Doctor-specific appointment scheduling with conflict prevention against existing bookings.
- **Required Content / Digital Delivery:** Appointment confirmation, patient invoices/receipts, and role-protected visit/prescription records.
- **Required Customer Account:** Upcoming & past appointments; Patient invoices & receipts; Role-protected visit/prescription summary
- **Expected Owner & Staff Operations:** Owner: Clinic profile & departments, Doctors & staff schedules, Services & consultation fees, Patient registry & appointments, Billing & clinic reports. Staff: Doctor: assigned patients, visit notes, diagnoses, prescriptions only, Receptionist: appointment scheduling & check-in.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/healthcare-clinics`
- **HTTP Status:** `200` | **Page Title:** `Healthcare & Clinics — Official Storefront`
- **Hero Present:** `true` | **H1:** `None detected` | **CTA Links:** `25`
- **Images:** `1` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`24967ms`, FCP=`27652ms`, LCP=`27652ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `5` | **Failed Requests:** `3`
- **Unauthenticated `/admin/healthcare-clinics` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Fhealthcare-clinics`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/healthcare_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/healthcare_v1-desktop.png)

**Observed Console Errors (Sample):**
- `Failed to load resource: the server responded with a status of 404 (Not Found)`
- `A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up. This can happen if a SSR-ed Client Component used:  - A server/client branch `if (typeof windo`
- `%o  %s Error: Invalid src prop (https://randomuser.me/api/portraits/women/68.jpg) on `next/image`, hostname "randomuser.me" is not configured under images in your `next.config.js` See more info: https://nextjs.org/docs/m`
- `Failed to load resource: the server responded with a status of 404 (Not Found)`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 7 | HTTP 200, hero=true, runtimeCrash=false |
| Listings, catalogue & detail pages | 12 | 10 | 20 routes under `/site/[slug]/healthcare`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Healthcare & Clinics benchmark |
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
- **Acceptance Criteria:** Booked slots cannot be double-booked; patient medical/billing data is strictly isolated by patient & tenant; zero public exposure of patient records.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/healthcare-clinics`.
