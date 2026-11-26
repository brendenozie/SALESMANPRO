# SALESMANPRO — PAYMENT, BOOKING & DIGITAL ACCESS AUDIT

**Date:** 2026-11-26  
**Scope:** Non-Ghuba SalesmanPro payment initiation, server-side verification, manual M-Pesa Till workflow, event ticketing, course enrollment, digital downloads, service/clinic/travel bookings, and media entitlements.  
**Ghuba Protection:** `lib/paymentsv2/ghuba.ts` and all Ghuba checkout endpoints were NOT modified or executed.

---

## 1. Payment Infrastructure Verification Matrix

| Payment / Transaction Flow | Primary Code Path | Server-Side Verification? | Tenant Isolation? | Status |
|---|---|---|---|---|
| **Standard Ecommerce & Service Orders** | `app/api/shop/serviceOrders/route.ts`, `lib/orders/processOrderPayment.ts`, `lib/payments/syncPayment.ts` | **Yes** — server-authoritative order totals & payment sync | **Yes** | **VERIFIED WORKING** (Gateway live settlement **NOT VERIFIED** — sandbox credentials not exercised) |
| **LMS Course Enrollment & Checkout** | `app/api/lms/enroll/route.ts`, `app/api/lms/checkout/route.ts` | **Yes** — reads authoritative `course.price` from DB; returns `402` if paid course has remaining balance; free/100%-scholarship courses bypass payment cleanly | **Yes** (`course.companyId`, `assertEducationModel`) | **VERIFIED WORKING** |
| **Digital Product Downloads** | `lib/digital-products/entitlement-service.ts`, `lib/shop/digital-checkout.ts` | **Yes** — rejects issuance when `paymentVerified: false` (`PAYMENT_NOT_VERIFIED`); unauthenticated download returns `401`; digital-only cart bypasses shipping | **Yes** (`companyId` + signed private S3 URLs) | **VERIFIED WORKING** (verified by `test:theme-ecosystem` E1–E5) |
| **Travel Booking Verification** | `app/api/site/[slug]/travel/bookings/verify/route.ts` | **Yes** — calls `verifyPaystackTransaction(reference)` server-side, reconciles `amountPaid` & `balanceDue`, writes audit log | **Yes** (`companyId: company.id`) | **VERIFIED WORKING** (live Paystack API **NOT VERIFIED** without sandbox key) |
| **Event Ticketing Checkout** | `app/api/events/checkout/route.ts` | **CRITICAL FAILURE (P0)** — `requireAuth: false` allows ANY unauthenticated public user to pass `paymentMethod: "cash" | "card" | "pos" | "in_person"` and **immediately mark paid tickets `PAID` with valid QR codes**! | **CRITICAL FAILURE (P0)** — `eventTicket.findMany({ where: { id: { in: ticketIds } } })` does NOT verify `dbTicket.eventId === eventId` or `dbTicket.companyId === companyId` | **BLOCKED — CRITICAL FAILURE** |
| **M-Pesa Till Two-Stage Verification** | `lib/payments/tillService.ts`, `app/api/payments/till/admin-confirm/route.ts`, `reject/route.ts`, `super-verify/route.ts` | **Strong Two-Stage Design** — rejects duplicate M-Pesa codes; requires `SUPER_ADMIN` for final `COMPLETED`/`PAID` transition | **CRITICAL FAILURE (P0)** — `adminConfirmPayment()` & `rejectPayment()` do NOT verify `order.companyId === adminUser.companyId`! Tenant A Admin can confirm/reject Tenant B's Till order. (**ADVISORY ONLY** — shared with Ghuba; see Ghuba Advisory Register `ADV-002`) | **BLOCKED — CRITICAL FAILURE** |
| **Service & Healthcare Slot Availability** | `lib/services/availabilityEngine.ts`, `app/api/site/[slug]/healthcare/booking/route.ts` | **Yes** — pre-payment `calculateServiceAvailability()` prevents double-booking taken slots; healthcare booking filters out existing non-canceled appointments | **Yes** (`companyId: company.id`) | **VERIFIED WORKING** |
| **Paid Media & Short-Form Playback** | `components/site/layouts/MediaLayout/**`, `app/api/media/assets/route.ts` | **Incomplete** — Media asset admin CRUD is strictly tenant-scoped (`resolveAuthorizedCompany`), but `MediaLayout` storefront lacks an integrated paywall-gated playback flow & falls back to hardcoded demo video links | **Admin: Yes / Storefront: Partial** | **PARTIALLY FUNCTIONAL** |

---

## 2. Sandbox / External Provider Dependency Disclosure

Per Section 5D: *"Where an integration cannot be tested because sandbox credentials or a provider environment are unavailable, mark it NOT VERIFIED, document the missing dependency and do not award full functionality credit."*

- **M-Pesa Daraja STK Push / Callback Settlement:** **NOT VERIFIED** (live Safaricom sandbox callback tunnel not active in local baseline).
- **Paystack / Stripe / PayPal Live Webhook Settlement:** **NOT VERIFIED** (external webhook delivery to `localhost:3000` not configured during baseline).
- **Zero real customer charges** were initiated during this certification baseline.
