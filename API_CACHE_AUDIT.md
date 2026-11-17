# API Caching Architecture Audit

- **Primary Cache Layer**: [lib/cache.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/cache.ts) backed by Redis ([lib/redis.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/redis.ts), `ioredis ^5.9.2`) with a bounded 5,000-entry in-memory `Map` fallback and `inFlightRequests` singleflight map.
- **Test Verification**: `tests/performance-cache-audit.test.ts` **PASSED 7/7 checks** (TTL expiration, tenant key isolation via `buildTenantCacheKey`, 30-way singleflight stampede protection, wildcard `SCAN` invalidation, and `5402.7x` warm vs. cold speedup in local in-memory mode). Note: `isRedisConnected` was `false` in that run because `lazyConnect: true` defers connection until first Redis command or fallback.

---

## 1. Current Caching Adoption

- **Routes with cache signals (`lib/cache`, `Redis`, `unstable_cache`, `NextRevalidate`, `Cache-Control`)**: **605 / 1,383** route files.
- **Strengths in `lib/cache.ts`**:
  - `fetchWithCache` implements **singleflight** stampede protection (`inFlightRequests` map).
  - `cacheDel` uses non-blocking `redisConnection.scan(..., "MATCH", ..., "COUNT", 100)` rather than blocking `KEYS *`.
  - `buildTenantCacheKey(companyId, resource, params)` deterministically sorts parameters and prefixes keys with `tenant:${safeTenant}:...`.

---

## 2. Caching Deficiencies & Risks Observed

1. **Tenant Isolation Risk if Cache Key Omits Auth Context**:
   - In routes without `resolveAuthorizedCompany` (e.g., [admin/academic-years/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/academic-years/route.ts#L12)), `buildTenantCacheKey(companyId, ...)` uses an unauthenticated `searchParams.get("companyId")`, which isolates keys per `companyId` in Redis but still serves cached data to unauthorized callers.
2. **Inconsistent / Redundant Invalidation Keys**:
   - [admin/academic-levels/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/academic-levels/route.ts#L76-L78) calls `cacheDel('tenant:${companyId}:academic-levels:*')` twice identically and also clears `admin:academic-levels:*`.
   - [admin/academic-years/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/academic-years/route.ts#L75-L80) fires 6 sequential `await cacheDel(...)` wildcard `SCAN`s on every `POST`, adding unnecessary Redis round-trips.
3. **Uncached Read-Heavy Analytics Routes**:
   - [admin/[slug]/analytics/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/[slug]/analytics/route.ts) and [admin/[slug]/blog-analytics/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/admin/[slug]/blog-analytics/route.ts) aggregate up to 90–365 days of daily metrics on every request with zero `fetchWithCache` or `Cache-Control` caching.
4. **In-Memory Fallback Divergence in Multi-Instance Deployments**:
   - When Redis is unavailable or hits Upstash quota (`markRedisQuotaExceeded()`), `memoryCache` is per-process, meaning cache invalidations on one server instance do not clear `memoryCache` on another instance.

---

## 3. Route-by-Route Caching Classification Guidelines

| Class | Examples | Recommended Strategy |
|---|---|---|
| **A. Highly Cacheable** | Public store info (`findCompanyCached`), public categories, public catalog, `plans` | `fetchWithCache` (60–300s TTL + SWR) + `Cache-Control: public, s-maxage=...`, invalidated on merchant mutation |
| **B. Conditionally Cacheable** | Store analytics (`admin/[slug]/analytics`, `blog-analytics`), search results, tenant lists (`academic-levels`, `academic-years`) | **Auth + tenant-verified first**, then `fetchWithCache(buildTenantCacheKey(authRes.companyId, ...), ..., 30-60s)` + `Cache-Control: private` |
| **C. Non-Cacheable** | `auth/*`, `payments/*`, `mpesa/*`, `webhooks/*`, `credit`, `pay/fee/status`, `orders/track` | `Cache-Control: no-store, max-age=0`; never store in `lib/cache` |
