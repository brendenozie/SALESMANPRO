# SalesmanPro Multi-Vertical Service Management — Verification & E2E Test Report

**Report Date:** 2026-11-13

## 1. Environment & Scope Note

- **Local MongoDB (`127.0.0.1:27017` / `SALESMANDB`):** Connected after fixing `.env` line 60 (`&&` → `&`).
- **`npx prisma db push`:** Connected to `SALESMANDB`, but exited with `E11000 duplicate key error collection: SALESMANDB.Company index: Company_domain_key dup key: { domain: null }` due to pre-existing `Company` documents with `domain: null`.
- **Prisma Schema & Client:** `npx prisma validate` and `npx prisma generate` succeeded (Prisma Client v5.22.0).
- **Live MongoDB Smoke Test (`tests/service-live-db.smoke.ts`):** Executed directly against `SALESMANDB` (`npx ts-node --project tsconfig.worker.json tests/service-live-db.smoke.ts`) — **PASS** (exit code `0`). Caught and fixed an `OrderChannel` enum mismatch (`normalizeOrderChannel` added in `lib/services/serviceLifecycle.ts` so `"STOREFRONT"`/`"GHUBA"` map cleanly to `"WEBSITE"`).
- **Mocked Unit/Integration Suite (`tests/service-management.test.ts`):** Executed via `npx ts-node --project tsconfig.worker.json tests/service-management.test.ts` — **8/8 PASS** (exit code `0`).

## 2. Automated Test Results (`tests/service-management.test.ts`)

| # | Test Case | Result | Verified Behaviour |
|---|---|---|---|
| 1 | UTC date bounds & `dayOfWeek` | **PASS** | `parseDateBoundsUTC("2026-11-18")` produces `2026-11-18T00:00:00.000Z` to `2026-11-18T23:59:59.999Z`, `dayOfWeek: 3` |
| 2 | Availability shifts, breaks & PII stripping | **PASS** | `10:00` slot blocked by `10:00–10:30` break; `11:00` slot available; staff `email` omitted from `staffMembers` |
| 3 | `APPROVED` `StaffLeave` enforcement | **PASS** | All slots marked unavailable on `2026-11-19` when staff has `APPROVED` leave (`userId` matched against `StaffProfile.userId`) |
| 4 | Concurrent double-booking prevention & Ghuba attribution | **PASS** | Parallel `Promise.allSettled` calls for same exclusive staff/slot: 1 succeeds, 1 throws `SlotConflictError` (409); `marketplaceListingId` preserved |
| 5 | Idempotency key deduplication | **PASS** | Repeated `createAuthoritativeServiceBooking` with same `idempotencyKey` returns `alreadyExists: true` with identical booking ID |
| 6 | Lifecycle state machine & multi-tenant isolation | **PASS** | `REQUESTED -> CONFIRMED -> COMPLETED` succeeds; `COMPLETED -> CONFIRMED` throws `StateTransitionError`; cross-tenant transition rejected |
| 7 | Ghuba listing flag preservation | **PASS** | `showOnGhuba`, `ghubaStatus`, `ghubaAdminApproved` remain untouched |
| 8 | WhatsApp `bookService` → `confirmServiceBooking` → `cancelServiceBooking` | **PASS** | Booking created with `bookingReference`, confirmed and cancelled via `bookingReference` |

**Summary:** 8/8 tests passed (`ALL 8 SERVICE MANAGEMENT TESTS PASSED`).

## 3. Blocked / Pending Live Verification

The following require a live MongoDB instance and running Next.js server:
- Live HTTP integration tests against `/api/services/availability`, `/api/services/bookings`, `/api/services/jobcards`, `/api/services/schedules`, and `/api/shop/serviceOrders`.
- Browser UI walkthroughs for `/admin/[slug]/appointments`, `/admin/[slug]/job-cards`, `/admin/[slug]/staff-schedules`, and `/site/[slug]/service-provider/checkout`.

