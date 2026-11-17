# API Request Validation & Response Contract Audit

- **Scope**: 1,383 route files (2,295 HTTP method handlers) across `app/`.

---

## 1. Contract & Validation Findings

| Metric | Count | Details |
|---|---:|---|
| Route files missing Zod/ObjectId validation on mutations | **866 / 1,383** | Manual `if (!field)` checks or direct destructuring from `req.json()` |
| Route files returning raw `err.message` / `error.message` | **506 / 1,383** | Leaks internal error details to clients |
| Route files with wildcard CORS (`*`) | **775 / 1,383** | Applied globally by `withApiHandler`, `lib/apiResponse.ts`, and inline `CORS_HEADERS` |
| Route files missing `try/catch` (and not wrapped in `withApiHandler`) | **38 / 1,383** | Unhandled promise rejections can return generic 500s without structured JSON |
| Route files with `UNKNOWN` exported HTTP method | **2 / 1,383** | [app/api/social/connect/[platform]/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/social/connect/[platform]/route.ts) (1-line stub) and [app/api/admin/db/backup/s3up/backu/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/db/backup/s3up/backu/route.ts) |

---

## 2. Response Envelope Inconsistencies

Across inspected routes, at least **4 incompatible JSON response shapes** coexist:
1. `formatResponse(success, data, message, status)` ([lib/formatResponse.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/formatResponse.ts)): `{ success, data, message, ... }`.
2. Direct `NextResponse.json({ error: "..." }, { status })` (e.g., [admin/[slug]/blogs/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/[slug]/blogs/route.ts), [credit/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/credit/route.ts)).
3. `{ ok: true | false, error?: "..." }` (e.g., [auth/verify-email/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/auth/verify-email/route.ts), [webhooks/ghuba/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/webhooks/ghuba/route.ts)).
4. `{ success: true, links, count }` or `{ accounts, total, page }` without a `data` wrapper (e.g., [pay-links/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/pay-links/route.ts), [credit/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/credit/route.ts)).

---

## 3. HTTP Method & Status Code Issues

- **State Mutation on `GET`**: [auth/verify-email/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/auth/verify-email/route.ts#L4-L18) consumes a one-time verification token on `GET`.
- **Incorrect `200` on Created Resources**: [access/points/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/points/route.ts#L58), [access/policies/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/policies/route.ts#L59), and [access/visitors/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/visitors/route.ts#L86) return `200` instead of `201` on `POST` creation.
- **Unwrapped `req.json()`**: Routes like [credit/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/credit/route.ts#L67) and [payment-settings/update/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/payment-settings/update/route.ts#L32) call `await req.json()` without `.catch(() => null)` or returning `400` on malformed JSON, causing `500` errors on invalid JSON bodies.
- **Pagination Gaps**: 335 routes call `findMany` without `take`; [credit/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/credit/route.ts#L37) parses `page` without `Math.max(1, ...)` or `isNaN` guard (`skip: NaN` if `?page=abc`).

---

## 4. Recommendations

1. Standardize new/refactored endpoints on `withApiHandler` + `formatResponse` + Zod `safeParse` (preserving backward-compatible response keys for existing mobile/desktop/frontend consumers).
2. Add a shared `parseJsonBody(req, schema)` helper that returns `400` on malformed JSON or Zod validation failure before any DB call.
3. Strip `err.message` from 500 responses in production (log internally with `requestId` + Sentry).
