# THEME CERTIFICATION REPORT: `restaurant@v1` — Bistro, Restaurant & Food Delivery

**Date:** 2026-11-26  
**Business Category:** Restaurants & Food Delivery (`restaurant-food-delivery`)  
**Audit Depth:** Extensive  
**Shell Layout:** `components/site/layouts/RestaurantLayout`  
**Live Test Store:** `/site/restaurant-food-delivery` (Restaurant & Food Delivery)  
**Customer-Facing Score:** **77 / 100**  
**Administration Score:** **84 / 100**  
**Certification Status:** **BLOCKED — CRITICAL FAILURE**

---

## 1. Intended Business Purpose & Operational Contract
- **Intended Purpose:** Present live restaurant menus with modifiers/add-ons, availability toggles, delivery zones/pickup, table reservations, kitchen workflow, and order dispatch.
- **Primary Customer Journey:** Landing -> Menu Categories & Availability -> Dish Detail (Sizes/Add-ons) -> Cart -> Delivery/Pickup Checkout -> Verified Payment -> Kitchen Prep -> Dispatch/Collection -> Order History
- **Required Landing Elements:** Appetizing menu-led hero; Featured dishes & specials; Opening hours & delivery/pickup info; Table reservation CTA
- **Required Listing / Catalogue:** Menu grouped by categories with real-time unavailable/sold-out badges, prices, dietary tags, and quick-add.
- **Required Detail Page:** Dish description, image, size variations, add-ons/modifiers, special kitchen instructions, and Add to Order.
- **Required Transactions:** Food order checkout (delivery/pickup) and table reservations.
- **Required Payments:** M-Pesa, Paystack, Stripe, or Cash on Delivery with server verification.
- **Required Booking / Enrolment:** Table reservation with party size, date, and time slot.
- **Required Content / Digital Delivery:** Order receipt & live preparation/delivery status updates.
- **Required Customer Account:** Order history & live order status; Saved delivery addresses; Table reservations
- **Expected Owner & Staff Operations:** Owner: Menu items, modifiers & availability toggles, Delivery zones & fees, Kitchen Display / order status workflow, Tables, areas & reservations, Ingredients & recipes, POS & thermal printers. Staff: Kitchen staff: prep status updates, Waiter/cashier: table POS & bill split, Driver: delivery dispatch.

---

## 2. Live Browser Walkthrough & Runtime Evidence
- **Live Walkthrough Status:** Live store `/site/restaurant-food-delivery` mapped in MongoDB (listings=64, products=0, orders=0); covered by automated 40/40 theme-ecosystem integrity suite and static layout audit (15 files, buildUrl=false, placeholders=false).

---

## 3. Category Scorecard (Customer-Facing)
| Category | Weight | Score | Notes |
|---|---:|---:|---|
| Business identity & theme responsibilities | 10 | 9 | Aligned to vertical |
| Landing page & discovery | 8 | 6 | Static & suite verified |
| Listings, catalogue & detail pages | 12 | 10 | 18 routes under `/site/[slug]/restaurent`; 66/66 detail pages tenant-scoped |
| Business-specific workflows | 15 | 13 | Evaluated against Restaurants & Food Delivery benchmark |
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
  - CRIT-004 (P0 Advisory — Shared w/ Ghuba): TillPaymentService.adminConfirmPayment/rejectPayment missing order.companyId check.
- **Known Limitations:**
  - None beyond platform-level P0s.
- **Acceptance Criteria:** Admin marks item unavailable -> customer cannot order it; complete food order flows through payment, kitchen prep, and completion.
- **Regression Gate:** `npm run test:theme-ecosystem`, `npm run test:route-access`, plus Playwright walkthrough on `/site/restaurant-food-delivery`.
