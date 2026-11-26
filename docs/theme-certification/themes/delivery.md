# THEME CERTIFICATION REPORT: `delivery@v1` — Courier & Express Logistics

**Date:** 2026-11-26  
**Business Category:** Logistics & Delivery Services (`logistics`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/DeliveryLayout`  
**Live Test Store:** `/site/logistics` (LOGISTICS)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **79 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Enable customers to request pickups/shipments, calculate delivery charges, track shipments in real time, and let admins dispatch drivers/fleet with proof of delivery.
- **Primary Customer Journey:** Landing -> Request Delivery (Pickup/Drop-off, Package Details) -> Quote & Payment -> Tracking Code Issued -> Live Shipment Tracking -> Proof of Delivery
- **Required Landing Elements:** Logistics hero with Track Shipment & Book Delivery CTAs; Service tiers & coverage zones; Pricing/quote calculator; Contact & dispatch info
- **Required Listing / Catalogue:** Delivery service tiers, fleet options, and coverage zones.
- **Required Detail Page:** Delivery request form (pickup/drop-off, parcel weight/type, recipient) and live shipment tracking page.
- **Required Transactions:** Delivery request creation, charge calculation, payment, and tracking code issuance.
- **Required Payments:** Prepaid or pay-on-delivery with server verification.
- **Required Booking / Enrolment:** Pickup slot scheduling & driver assignment.
- **Required Content / Digital Delivery:** Waybill/tracking number, status updates, and proof-of-delivery receipt.
- **Required Customer Account:** Active shipments & live status; Shipment history; Saved pickup/drop-off addresses; Invoices
- **Expected Owner & Staff Operations:** Owner: Shipment & delivery requests queue, Drivers & fleet management, Dispatch & route assignments, Delivery zones & pricing, Failed delivery & POD tracking. Staff: Driver: assigned routes/deliveries, status transitions, POD capture.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/logistics` mapped in MongoDB (listings=1, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (35 files, buildUrl=true, placeholders=true).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 18 routes under `/site/[slug]/logistics`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Logistics & Delivery Services benchmark |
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
- **Acceptance Criteria:** Customer creates delivery request -> receives tracking ID -> admin assigns driver -> status updates reflect on public tracking page.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/logistics`.
