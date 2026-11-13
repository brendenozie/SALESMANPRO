# SalesmanPro Multi-Vertical Service Management — Security & Tenant Isolation Audit

**Audit Date:** 2026-11-13

## 1. Authentication & Tenant Scoping

All administrative and operational endpoints now enforce `withApiHandler` with `requireAuth: true`, `requireTenant: true`, and `requireRateLimit: true`, resolving the authorized tenant exclusively via `context.companyId` (`resolveAuthorizedCompany`):
- `GET / PATCH /api/services/bookings`: Scoped strictly to `context.companyId`. Cross-tenant `bookingId` transitions are rejected.
- `GET / POST / PATCH /api/services/jobcards`: Scoped strictly to `context.companyId`. `PATCH` verifies `existing.companyId === context.companyId` before updating, remediating the prior cross-tenant IDOR vulnerability.
- `GET / POST /api/services/schedules`: Scoped strictly to `context.companyId`; verifies `staffProfile` belongs to `context.companyId` before writing schedules.

## 2. Public Endpoint Hardening

- `GET /api/services/availability`: Rate-limited (`requireRateLimit: true`), validates `companyId` as a 24-character hex ObjectId, and strips staff PII (`email` is no longer returned in `availableStaff`).
- `POST /api/services/bookings`: Rate-limited (`requireRateLimit: true`), validates input, and enforces atomic slot locking + idempotency.

## 3. Concurrency, Idempotency & State Integrity

- **Double-Booking Prevention:** `withSlotLock` combines an in-process mutex with Redis `acquireIdempotencyLock`, wrapping conflict checks and `prisma.serviceBooking.create` inside `prisma.$transaction`. Overlapping reservations throw `SlotConflictError` (HTTP 409).
- **Idempotency:** `ServiceBooking.idempotencyKey` prevents duplicate bookings from WhatsApp retries or double-submitted checkouts.
- **Server-Side State Machine:** `ALLOWED_BOOKING_TRANSITIONS` in `lib/services/serviceLifecycle.ts` blocks invalid transitions (e.g., `COMPLETED -> CONFIRMED`) with `StateTransitionError`, while appending immutable entries to `auditHistory`.

