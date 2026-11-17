# API Database Performance & Integrity Audit

- **Database Engine**: MongoDB via Prisma `^5.22.0` ([prisma/schema.prisma](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/prisma/schema.prisma), 16,249 lines: **451 models**, **1,363 `@@index`**, **93 `@@unique`**).
- **Connection Singleton**: [server/db/prismadb.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/server/db/prismadb.ts) properly reuses a global `PrismaClient` singleton (`globalThis.prisma`) rather than instantiating clients per request.

---

## 1. Quantified Static Database Findings (Across 1,383 Route Files)

| Pattern | Files Affected | Risk / Impact |
|---|---:|---|
| Routes accessing Prisma/MongoDB | **1,093 / 1,383** | Core data tier |
| `findMany()` without `take` limit (`UNBOUNDED_FINDMANY_RISK`) | **335** | Memory exhaustion, slow serialization, timeouts on growing tenants |
| Sequential `await prisma.*` inside `for` loops (`POTENTIAL_N_PLUS_1_LOOP`) | **12** | Linearly scaling DB round-trips per request |
| `while (true)` sequential DB uniqueness loop | **1+** ([companies/check-unique/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/companies/check-unique/route.ts#L52-L73)) | Unbounded sequential `findFirst`/`findUnique` queries under collision |

---

## 2. Observed Database Patterns (Good vs. Deficient)

### Strong Patterns (Model Implementations)
- [admin/[slug]/blog-analytics/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/[slug]/blog-analytics/route.ts#L49-L74): Uses explicit `select` projections and `Promise.all` to run `blogDailyMetric.findMany`, `comment.count`, `blogReaction.count`, and `newsletterSubscriber.count` in parallel.
- [admin/[slug]/blogs/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/[slug]/blogs/route.ts#L58-L71): Caps `limit` at 50 (`Math.min(50, ...)`), uses `skip`/`take` + `count` inside `Promise.all`.
- [pay/fee/[code]/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/pay/fee/[code]/route.ts#L50-L86): Parallelizes 4 independent lookups (`studentFeeRecord`, `student`, `company`, `paymentSettings`) with `Promise.all` and `select` projections.
- [webhooks/paystack/order/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/webhooks/paystack/order/route.ts#L45-L67): Wraps `customerOrder.update` and `payment.create` in `prisma.$transaction`.

### Deficient Patterns
1. **Unbounded `findMany` + Deep Nested `include`**:
   - [access/points/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/points/route.ts#L16-L24): `findMany` without `take` + nested `include: { devices: { include: { accessDevice: true } } }`.
   - [access/policies/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/access/policies/route.ts#L16-L26): `findMany` without `take` + nested `grants -> subject / accessPoint`.
   - [admin/academic-levels/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/academic-levels/route.ts#L31-L39) and [admin/academic-years/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/academic-years/route.ts#L21-L42): `findMany` without `take`.
2. **Missing `select` on Heavy Models**:
   - [admin/[slug]/analytics/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/[slug]/analytics/route.ts#L58-L61): Fetches full `storeDailyMetric` documents without `select`.
3. **Database Lookup Before Signature Rejection**:
   - [webhooks/paystack/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/webhooks/paystack/route.ts#L50-L61): Queries `prisma.customerOrder.findFirst()` on unverified `x-paystack-signature` requests during merchant-secret fallback, allowing unauthenticated attackers to trigger DB reads (and causing HTTP 500 instead of 400 when DB is unreachable, as observed in `webhook-cryptographic-security.test.ts`).
4. **ObjectId Validation Gaps**:
   - Routes like [mpesa/initiate/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/mpesa/initiate/route.ts#L60) pass unvalidated `orderId` directly into `findUnique({ where: { id: orderId } })`, risking Prisma `P2023` errors on malformed IDs. (`lib/auth/tenantScope.ts` has `isValidObjectId`, which should be reused consistently.)

---

## 3. Recommendations

1. Enforce `take` caps (e.g., max 100, cursor pagination for large collections) across the **335** unbounded `findMany` routes.
2. Refactor the **12** `for`-loop `await prisma.*` N+1 patterns to batched `in: [...]` queries or `Promise.all`.
3. Replace the `while (true)` loop in `companies/check-unique` with a single prefix regex/indexed query (`startsWith`) + in-memory suffix selection.
4. Validate 24-hex ObjectIds via `isValidObjectId` before Prisma `findUnique`/`findFirst` queries.
