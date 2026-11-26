# THEME CERTIFICATION REPORT: `ecommerce-agrovet@v1` — Agrovet & Agricultural Supplies

**Date:** 2026-11-26  
**Business Category:** Conventional E-Commerce Store (`ecommerce`)  
**Audit Depth:** Standard  
**Shell Layout:** `components/site/layouts/EcommerceAgrovetLayout`  
**Live Test Store:** `/site/agrovet` (Agrovet )  
**Customer-Facing Score:** **79 / 100**  
**Administration Score:** **82 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Operate a full online retail shop for Agrovet & Agricultural Supplies with product discovery, variants, stock control, cart, checkout, verified payment, receipts, and order management.
- **Primary Customer Journey:** Landing -> Category/Search/Filter -> Product Detail (Variants, Stock, Price) -> Add to Cart -> Checkout & Delivery/Collection -> Verified Payment -> Order Confirmation, Receipt & Account History
- **Required Landing Elements:** Niche-appropriate product-led hero with valid CTA; Product categories; Featured/latest products from DB; Promotions & store contact details
- **Required Listing / Catalogue:** Category & subcategory navigation, search, price/attribute filters, sorting, pagination, stock badges, and tenant-scoped product cards.
- **Required Detail Page:** Product gallery, title, description, price, stock status, variants/options, Add to Cart, wishlist/save, related products, and tokenized tenant URL.
- **Required Transactions:** Cart add/update/remove, promo code validation, shipping/collection calculation (digital-only shipping bypass), order creation, and order tracking.
- **Required Payments:** M-Pesa, Paystack, Stripe, PayPal, Till (two-stage verified), or COD with server-side verification before marking PAID.
- **Required Booking / Enrolment:** N/A.
- **Required Content / Digital Delivery:** Order receipt/invoice; for digital products (e.g., e-books in book-store), signed S3 download entitlements issued ONLY after verified payment.
- **Required Customer Account:** Order history & tracking; Saved shipping addresses; Wishlist/favourites; Digital downloads (if applicable); Receipts
- **Expected Owner & Staff Operations:** Owner: Products, categories, variants & inventory CRUD, Order processing & fulfillment, POS & cashier sessions, Payment & shipping settings, Promotions & coupons, Customers & reports. Staff: Cashier: POS sales, Fulfillment staff: order packing/dispatch, Inventory clerk: stock adjustments.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Tested URL:** `http://127.0.0.1:3000/site/agrovet`
- **HTTP Status:** `200` | **Page Title:** `Agrovet — Official Storefront`
- **Hero Present:** `true` | **H1:** `High-Yield Hybrids` | **CTA Links:** `50`
- **Images:** `15` total, `0` broken
- **Performance (Local Dev Server):** TTFB=`3984ms`, FCP=`4359ms`, LCP=`5075ms`, CLS=`0`
- **Responsive Overflow:** Desktop(1440px)=`false`, Tablet(768px)=`false`, Mobile(375px)=`false`
- **Console Errors:** `8` | **Failed Requests:** `0`
- **Unauthenticated `/admin/agrovet` Guard:** `http://127.0.0.1:3000/signin?callbackUrl=http%3A%2F%2F0.0.0.0%3A3000%2Fadmin%2Fagrovet`
- **Evidence Screenshot:** [`docs/theme-certification/evidence/ecommerce-agrovet_v1-desktop.png`](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/docs/theme-certification/evidence/ecommerce-agrovet_v1-desktop.png)

**Observed Console Errors (Sample):**
- `A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up. This can happen if a SSR-ed Client Component used:  - A server/client branch `if (typeof windo`
- `React does not recognize the `%s` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `%s` instead. If you accidentally passed it from a parent component,`
- `React does not recognize the `%s` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `%s` instead. If you accidentally passed it from a parent component,`
- `React does not recognize the `%s` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `%s` instead. If you accidentally passed it from a parent component,`

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 7 | HTTP 200, hero=true, runtimeCrash=false |
| Listings, catalogue & detail pages | 12 | 10 | 15 routes under `/site/[slug]/agrovetecommerce`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Conventional E-Commerce Store benchmark |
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
  - CRIT-004 (P0 Advisory — Shared w/ Ghuba): TillPaymentService.adminConfirmPayment/rejectPayment missing order.companyId check.
- **Known Limitations:**
  - Layout components contain hardcoded placeholder strings (e.g., example.com / Lorem ipsum / demo names).
- **Acceptance Criteria:** Customer completes end-to-end purchase with real DB products, verified payment, stock update, persisted order history, and tenant-isolated admin fulfillment.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/agrovet`.
