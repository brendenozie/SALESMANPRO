# API Security Audit Report (Refreshed)

- **Last Verified Date**: `2026-11-24` (Baseline audit originally recorded at `b5ef6d315` on `2026-11-17`)
- **Scope**: 1,383 ledger route files statically re-scanned via `scripts/audit/deep-static-audit.ts` (note: 71 newer route files exist on disk, bringing total disk routes to 1,454 — pending ledger reconciliation via `scripts/audit/discover-apis.ts`).
- **Remediation Status**: **All 10 Critical Findings (`SEC-001` – `SEC-010`) and major High/Medium findings have been remediated and verified by line inspection.**

---

## 1. Critical Security Findings — Remediation Verification

| ID | Severity | Endpoint / File | Status | Verification Evidence |
|---|---|---|---|---|
| SEC-001 | **CRITICAL** | `withApiHandler` ([lib/hooks/withApiHandler.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/hooks/withApiHandler.ts#L242-L275)) | **FIXED** | Clones JSON body on `POST`/`PUT`/`PATCH`/`DELETE`, extracts `body.companyId ?? body.storeId`, and rejects query/body mismatches with `403`. Static `bodyCompanyIdTrustRisk` dropped from **257 → 3** (remaining 3 are specialized admin/biometric/impersonate routes). |
| SEC-002 | **CRITICAL** | [payment-settings/update/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/payment-settings/update/route.ts#L45-L90) | **FIXED** | Wrapped in `withApiHandler`, derives `companyId` from `context.companyId`, validates payload with Zod, and encrypts secrets with AES-256-GCM. |
| SEC-003 | **CRITICAL** | [credit/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/credit/route.ts#L11-L102) | **FIXED** | Both `GET` and `POST` wrapped in `withApiHandler(..., { requireAuth: true, requireTenant: true, requireRateLimit: true })` using `context.companyId`. |
| SEC-004 | **CRITICAL** | [mpesa/initiate/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/mpesa/initiate/route.ts#L66-L135) | **FIXED** | Rate-limited (`checkout` tier), Zod-validated, derives authoritative `amount` from `order.totalFinalPrice ?? order.totalPrice`, and enforces caller ownership (authenticated owner/tenant staff/super-admin, or guest phone match against persisted order phone). |
| SEC-005 | **CRITICAL** | [pay-links/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/pay-links/route.ts#L41-L103) | **FIXED** | Both `GET` and `POST` wrapped in `withApiHandler(..., { requireAuth: true, requireTenant: true, requireRateLimit: true })`. |
| SEC-006 | **CRITICAL** | [access/events](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/events/route.ts#L25-L42), [points](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/points/route.ts#L9-L41), [policies](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/policies/route.ts), [visitors](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/visitors/route.ts) | **FIXED** | `POST /api/access/events` validates `x-device-key` against `prisma.accessDevice` (`401` on missing/invalid); `points`/`policies`/`visitors` wrapped in `withApiHandler` with auth, tenant isolation, and `take` caps. |
| SEC-007 | **CRITICAL** | [webhooks/ghuba/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/webhooks/ghuba/route.ts#L17-L38) | **FIXED** | Fails closed (`500` if `GHUBA_API_KEY` missing, `400` if signature missing) and uses `crypto.timingSafeEqual`. |
| SEC-008 | **CRITICAL** | [webhooks/paypal/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/webhooks/paypal/route.ts#L26-L70) | **FIXED** | Fails closed (`500` if credentials/webhookId unset) and enforces `verification_status === "SUCCESS"`. |
| SEC-009 | **CRITICAL** | [admin/academic-years/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/academic-years/route.ts#L10-L58) (+ 162 formerly unauth admin files) | **FIXED** | Static `unauthenticatedAdminOrSuperAdminCount` dropped from **162 → 0**. |
| SEC-010 | **CRITICAL** | [payments/[gateway]/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/payments/%5Bgateway%5D/route.ts#L14-L165) | **FIXED** | Now enforces authenticated `session.user` (`401` if unauthenticated), verifies order ownership / tenant staff authorization (`403` if unauthorized), and sanitizes error redirects. |

---

## 2. Repo-Wide Static Scan Comparison (`b5ef6d315` vs. `2026-11-24`)

*Measured via `scripts/audit/deep-static-audit.ts` across 1,383 ledger route files:*

| Risk Signal | Baseline (`2026-11-17`) | Current (`2026-11-24`) | Status |
|---|---:|---:|---|
| Unauthenticated `/api/admin` or `/api/super-admin` files | 162 | **0** | **Resolved** |
| Unauthenticated financial/order/POS files | 38 | **0** | **Resolved** |
| `withApiHandler` mutations with `body.companyId` trust risk | 257 | **3** | Near-complete (`attendance/biometric`, `ghuba/capacity/adjust`, `admin/impersonate`) |
| Hardcoded fallback JWT secret | 3 | **0** | **Resolved** (fail-closed in [lib/auth/secret.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/auth/secret.ts)) |
| Missing rate limiting | 668 | **0** | **Resolved** |
| Wildcard CORS (`Access-Control-Allow-Origin: *`) | 775 | **0** | **Resolved** |
| Raw `err.message` / `error.message` leakage | 506 | **1** | Near-complete (`app/api/admin/leads/convert/route.ts`) |
| Unbounded `prisma.*.findMany()` without `take` | 335 | **0** | **Resolved** |
| Potential N+1 sequential `await prisma.*` loops | 12 | **0** | **Resolved** |
| `withApiHandler` with `requireAuth: false` | 23 (12 admin) | **16 (5 admin)** | **Hardened** — remaining 5 admin routes are `attendance/biometric` (device key), `db/backups/cron` (cron secret), and public storefront `POST` forms (`inquiries`, `offers`, `showings`) now hardened so unauthenticated callers cannot set privileged statuses (`Accepted`/`Closed`/`Completed`/`Responded`) or agent assignments. |

---

## 3. Additional Hardening Completed (`2026-11-24`)

- **Email Verification (`GET` State Mutation Fixed):** [app/api/auth/verify-email/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/auth/verify-email/route.ts) no longer consumes tokens on `GET` (redirects browser requests to `/verify-email`), and [app/verify-email/page.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/verify-email/page.tsx) now submits token verification via `POST`.
- **Public Lead/Booking `POST` Privilege Escalation Fixed:** [admin/inquiries/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/inquiries/route.ts), [admin/offers/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/offers/route.ts), and [admin/showings/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/showings/route.ts) now restrict status overrides, closure dates, contract URLs, and agent assignments to authenticated privileged staff.

---

## 4. Remaining Follow-Ups

1. **Reconcile 71 Newer Routes:** Run `scripts/audit/discover-apis.ts` to add the 71 newly created route files (1,454 total on disk vs. 1,383 in `API_AUDIT_PROGRESS.json`) and re-run `npm run audit:api`.
2. **Clean Up Last 4 Static Flags:** Review `app/api/admin/leads/convert/route.ts` (1 remaining raw error message) and the 3 remaining `bodyCompanyIdTrustRisk` routes (`attendance/biometric`, `ghuba/capacity/adjust`, `admin/impersonate`).
3. **Runtime DB Security Suite:** Execute `tenant-isolation-security.test.ts` and `webhook-cryptographic-security.test.ts` against a running MongoDB instance.
