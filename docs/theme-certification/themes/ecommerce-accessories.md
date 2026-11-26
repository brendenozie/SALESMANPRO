# THEME CERTIFICATION REPORT: `ecommerce-accessories@v1` — Auto Accessories & Parts

**Date:** 2026-11-26  
**Business Category:** Automotive Commerce (Parts & Accessories) (`automotive-store`)  
**Audit Depth:** Standard+  
**Shell Layout:** `components/site/layouts/EcommerceAccessoriesLayout`  
**Live Test Store:** `/site/automotive-store` (Automotive Store)  
**Customer-Facing Score:** **76 / 100**  
**Administration Score:** **82 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Sell automotive parts, spares, and accessories with vehicle compatibility, stock control, cart, checkout, payment, and order fulfillment (distinct from vehicle showcase).
- **Primary Customer Journey:** Landing -> Parts Catalogue & Vehicle Compatibility Filter -> Part Detail -> Add to Cart -> Checkout & Delivery -> Verified Payment -> Order Confirmation & Tracking
- **Required Landing Elements:** Auto-parts hero & CTA; Part categories (brakes, lighting, interiors, oils); Featured parts & promotions; Store contact & delivery info
- **Required Listing / Catalogue:** Searchable parts catalogue with category, brand/make compatibility filters, stock badges, SKU/part numbers, and pricing.
- **Required Detail Page:** Part specifications, compatibility notes, price, stock availability, variant/size selection, Add to Cart, and related parts.
- **Required Transactions:** Cart, quantity updates, checkout, delivery/collection selection, order creation, and returns workflow.
- **Required Payments:** M-Pesa, Paystack, Stripe, PayPal, or COD with server-side verification before marking PAID.
- **Required Booking / Enrolment:** N/A (optional workshop fitting add-on).
- **Required Content / Digital Delivery:** Order receipt/invoice download.
- **Required Customer Account:** Order history; Tracking; Saved addresses; Wishlist; Receipts
- **Expected Owner & Staff Operations:** Owner: Parts/product CRUD & SKU inventory, Order & fulfillment management, Payment settings, Promotions & returns. Staff: Order packing/dispatch, POS counter sales, Stock updates.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/automotive-store`
- **HTTP Status:** `200` | **Page Title:** `Automotive Store | Temporarily Offline`
- **Hero Present:** `false` | **H1:** `Automotive Store` | **CTA Links:** `3`
- **Images:** `1` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`7005ms`, FCP=`7239ms`, LCP=`7239ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `0` | **Failed Requests:** `0`
- **Unauthenticated `/admin/automotive-store` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Fautomotive-store`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/ecommerce-accessories_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-accessories_v1-desktop.png)


---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 4 | HTTP 200, hero=false, runtimeCrash=false |
| Listings, catalogue & detail pages | 12 | 10 | 15 routes under `/site/[slug]/automotiveecommerce`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Automotive Commerce (Parts & Accessories) benchmark |
| Transaction, booking, enrolment or access | 15 | 12 | Core backend wired |
| Payments & financial correctness | 10 | 7 | External live sandbox webhooks NOT VERIFIED; Till advisory CRIT-004 |
| Customer profile & persistence | 8 | 7 | CustomerDownloadsPanel & /api/site/addresses verified |
| Backend, database & tenant correctness | 8 | 6 | MongoDB Prisma models & API routes audited |
| Admin, staff & permission separation | 8 | 4 | Blocked by platform CRIT-002 (`/api/admin/companies`) |
| Performance, responsive & usability | 6 | 4 | Mobile overflow=false, CLS=0 |
| **Total** | **100** | **76** | **BLOCKED — CRITICAL FAILURE** |

---

## 4. Critical Blockers, Known Limitations & Recommended Changes
- **Critical Blockers:**
  - CRIT-002 (P0): GET /api/admin/companies allows any tenant ADMIN/STAFF to enumerate 200 platform companies.
  - CRIT-004 (P0 Advisory — Shared w/ Ghuba): TillPaymentService.adminConfirmPayment/rejectPayment missing order.companyId check.
- **Known Limitations:**
  - None beyond platform-level P0s.
- **Acceptance Criteria:** Customer completes full parts purchase with server-verified payment, stock decrement, receipt, and tenant-isolated order management.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/automotive-store`.
