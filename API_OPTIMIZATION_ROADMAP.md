# API Optimization & Remediation Roadmap

Prioritized by business, security, and performance impact without breaking existing web, Android, or WPF desktop consumers.

---

## Stage 1: Immediate Critical Security Fixes (P0 — Week 1)

1. **Harden `withApiHandler` against `body.companyId` IDOR (`DEF-001`)**:
   - Update [lib/hooks/withApiHandler.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/hooks/withApiHandler.ts) so that on `POST`/`PUT`/`PATCH`, if `req` has JSON `companyId` (or `storeId`), it is passed into `resolveAuthorizedCompany(context.user, requestedCompanyId)` rather than only checking `searchParams`/`x-company-id`.
   - Audit and update the **257** flagged mutation routes to read `context.companyId` exclusively.
2. **Lock Down Unauthenticated Financial & Payment Endpoints (`DEF-002`, `DEF-003`, `DEF-004`, `DEF-005`, `DEF-010`)**:
   - Add `withApiHandler` (`requireAuth: true, requireTenant: true`) to `payment-settings/update`, `credit`, `pay-links`, and `payments/[gateway]`.
   - Fix `mpesa/initiate` to verify order ownership and derive `amount` from `order.totalAmount`.
3. **Fail-Closed Webhook Verification (`DEF-007`, `DEF-008`, `DEF-012`)**:
   - Fix `webhooks/ghuba` (reject missing `x-ghuba-signature`), `webhooks/paypal` (fail closed if env credentials missing), `webhooks/mpesa`, `webhooks/sms`, and retire/consolidate `webhooks/mpesav1`.
4. **Lock Down `access/*` and Unauthenticated `admin/*` Routes (`DEF-006`, `DEF-009`, `DEF-013`)**:
   - Require `withApiHandler` on all `access/{events,points,policies,visitors}` and the 162 unauthenticated `admin/*` + 12 `requireAuth: false` admin routes.
5. **Remove Hardcoded JWT Fallback Secret (`DEF-011`)** and fix `process.env.NEXTAUTH_URL` race condition in `auth/[...nextauth]` (`DEF-015`).

---

## Stage 2: Rate Limiting, Validation & Contract Hardening (P1 — Weeks 2–3)

1. Apply `rateLimitAsync` (`auth`, `checkout`, `search` tiers from `lib/rate-limit.ts`) to the **668** unprotected routes, prioritizing `auth/verify-email`, `orders/track`, `pay/fee/stk-push`, `mpesa/initiate`, and `companies/check-unique`.
2. Add a shared `parseJsonBody(req, zodSchema)` helper to eliminate the **866** unvalidated mutation routes and **38** routes missing `try/catch`.
3. Sanitize the **506** routes returning raw `err.message` in 500 responses and narrow `CORS_HEADERS` on authenticated endpoints.

---

## Stage 3: Database & Caching Performance Optimization (P2 — Weeks 4–5)

1. Add `take` caps and cursor/page pagination across the **335** unbounded `findMany` routes.
2. Refactor the **12** `for`-loop N+1 queries and `companies/check-unique`'s `while (true)` loop.
3. Add `fetchWithCache` (`buildTenantCacheKey`) to read-heavy tenant analytics (`admin/[slug]/analytics`, `admin/[slug]/blog-analytics`) after auth/tenant checks, and deduplicate redundant `cacheDel` calls.

---

## Stage 4: Continuous API Quality Management & Complete Batch Verification (Ongoing)

1. Run the remaining **121** audit batches (`2,248` handlers) against a live local/staging MongoDB + Redis test instance to convert all `NOT VERIFIED` handlers to verified `PASS` / `PASS WITH WARNINGS` / `FAIL` with measured `p50`/`p95` latencies.
2. Integrate [discover-apis.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/audit/discover-apis.ts), [deep-static-audit.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/audit/deep-static-audit.ts), and [reconcile.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/audit/reconcile.ts) into CI/CD to block PRs introducing unauthenticated admin routes, unvalidated mutations, or unbounded `findMany` queries.
