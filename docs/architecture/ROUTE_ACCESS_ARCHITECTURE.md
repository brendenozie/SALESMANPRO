# SalesmanPro — Centralized Route, Path, Feature Flag & Tenant Access Architecture

## 1. Layered Control Separation

SalesmanPro intentionally separates six distinct governance dimensions so that disabling or piloting one capability never breaks unrelated pages or weakens tenant isolation:

| Layer | Purpose | Backing Store |
|---|---|---|
| **Environment Policy** | Restricts routes/flags to `development`, `staging`, or `production` | `RouteRegistryEntry.allowedEnvironments` / `FeatureFlagEntry.allowedEnvironments` |
| **Route Management** | Determines whether a URL, API endpoint, or Server Action can be accessed | `RouteRegistryEntry` + `data/route-access/route-inventory.json` |
| **Feature Flags** | Determines whether a capability inside an otherwise accessible page is enabled | `FeatureFlagEntry` (`services.*`, `ai.*`, `pos.*`, `education.*`, etc.) |
| **Tenant Whitelist** | Grants controlled testing/beta access to specific stores, users, or roles with expiry | `TenantAccessWhitelist` |
| **Role & Permissions** | Enforces operator role (`SUPER_ADMIN`, `ADMIN`, `MANAGER`, `STAFF`, etc.) | `lib/auth/authorization.ts` + `lib/auth/agentGuard.ts` |
| **Subscription Access** | Enforces plan tier & feature quotas (`Starter Store`, `Business Pro`, `Enterprise OS`) | `lib/subscriptions/enforce-limits.ts` + `subscription-plans.ts` |

---

## 2. Hybrid Registry & Multi-Tier Caching

- **Static Baseline (`data/route-access/route-inventory.json`)**: Generated via AST route discovery (`npm run routes:discover`) covering every Next.js App Router page, API HTTP method handler, and `"use server"` Server Action.
- **Authoritative MongoDB Overrides (`prisma/schema.prisma`)**:
  - `RouteRegistryEntry`
  - `FeatureFlagEntry`
  - `TenantAccessWhitelist`
  - `RouteAccessConfig` (singleton `key = "default"`)
  - `RouteAccessAuditLog` (immutable append-only with SHA-256 `checksum`)
  - `RoutePolicySnapshot` (emergency rollback snapshots)
- **Caching & PM2 Cluster Consistency (`lib/route-access/cache.ts`)**:
  - **L1 Cache**: Per-worker bounded in-memory bundle (5s TTL) & tenant-isolated decision cache (10s TTL).
  - **L2 Cache**: Shared Redis cache (`route_access:bundle:v1`, `route_access:policy_version`).
  - **Cluster Invalidation**: Every mutation increments `policyVersion` and broadcasts on Redis Pub/Sub channel `route_access:invalidate`, causing all PM2 workers to flush L1 immediately.

---

## 3. 12-Step Server-Side Evaluation Pipeline (`lib/route-access/evaluator.ts`)

1. **Identify Route & Critical Safeguard**: Matches path + HTTP method via `CompiledRouteIndex`. Critical auth/logout/OAuth/health/webhook/recovery paths bypass disablement.
2. **Resolve Environment**: `APP_ENV` / `NEXT_PUBLIC_APP_ENV` / `VERCEL_ENV` / `SENTRY_ENVIRONMENT` / `NODE_ENV`.
3. **Evaluate Global Route Availability**: `ACTIVE`, `DEVELOPMENT`, `TESTING`, `RESTRICTED`, or `DISABLED`.
4. **Resolve Authentication**: Validates verified session, `isActive`, and `emailVerified`.
5. **Resolve Effective Role & Permissions**: Enforces `SUPER_ADMIN_ONLY`, `ADMIN_ONLY`, `AUTHORIZED_ROLES`, and capability permissions.
6. **Resolve Authoritative Tenant Context**: Uses only server-verified `companyId`. Rejects conflicting client-supplied IDs (`403 TENANT_SPOOFING_DETECTED`).
7. **Evaluate Store Eligibility**: Evaluates explicit `superAdminOwnedStoresPolicy` (`EXPLICIT_OPT_IN` by default — never auto-exposes by category).
8. **Evaluate Whitelist & Deterministic Rollout**: Evaluates active, non-expired `TenantAccessWhitelist` (with intra-store `allowedUserIds` and `allowedRoles`) or SHA-256 bucketed `rolloutPercentage`.
9. **Evaluate Transitive Dependencies**: Verifies all module/flag/route prerequisites (circular dependencies rejected via 3-color DFS at write time).
10. **Evaluate Subscription Plans**: Integrates directly with `lib/subscriptions/enforce-limits.ts`.
11. **Evaluate Temporary Access Expiry**: Rejects expired route windows or whitelist grants (`403 ACCESS_EXPIRED`).
12. **Permit or Deny**: Returns standardized zero-leakage HTTP response (`401`, `403`, or `503`) and full 12-step diagnostic trace for the Super Admin Simulator.

---

## 4. Infrastructure Failure Policy Matrix

| Route Class | Behavior During DB / Policy Store Outage | Reason Code |
|---|---|---|
| Critical Infrastructure (`/signin`, `/api/auth/*`, `/api/health`, `/api/webhooks/*`, `/super-admin/system/route-access`) | **Fail-Safe Allow** | `CRITICAL_SAFEGUARD` |
| Static `PUBLIC` Discovery Routes (`/`, `/pricing`, `/about`, `/blog`) | **Fail-Open Allow** (configurable via `failOpenForPublic`) | `FAIL_OPEN_PUBLIC` |
| Privileged, Tenant-Sensitive, Development, Restricted, or Unknown APIs (`/admin/*`, `/super-admin/*`, `/api/admin/*`, `/api/pos/*`, `/api/ai/*`, `/agents/*`, `/clients/*`) | **Fail-Closed Deny (503)** | `POLICY_UNAVAILABLE` |

---

## 5. Enforcement Points

- **Edge Middleware (`middleware.ts` + `lib/route-access/edge.ts`)**: Forwards canonical `x-route-pathname`, `x-original-pathname`, `x-requested-host`, enforces strict `SUPER_ADMIN` on `/api/super-admin/route-access/*`, and blocks invalid query-string handover bypasses.
- **Unified API Wrapper (`lib/hooks/withApiHandler.ts`)**: Enforces `enforceApiRouteAccess` automatically on all wrapped API endpoints after tenant resolution.
- **Specialized Domain Auth Helpers**: `lib/ai/authHelper.ts`, `lib/school/schoolAuthContext.ts`.
- **App Router Server Layouts**: `app/layout.tsx`, `app/admin/[slug]/layout.tsx`, `app/agents/[slug]/layout.tsx`, `app/site/[slug]/layout.tsx`, `app/super-admin/layout.tsx`, `app/dashboards/layout.tsx`, `app/stores/layout.tsx`, `app/clients/layout.tsx`, `app/clients/[slug]/layout.tsx`, `app/doctor/layout.tsx`, `app/patient/layout.tsx`, `app/pos/layout.tsx`, `app/school/layout.tsx`.
- **Server Actions**: `actions/staff.ts`, `lib/actions/kra-settings.ts`, `lib/orders/enrollement.ts`.

---

## 6. Super Admin Operations Guide

Navigate to **Super Admin → System Management → Route & Feature Access** (`/super-admin/system/route-access`):

- **Activate / Deactivate a Route**: Open **Route Inventory**, search/filter for the route, click **Manage**, and select **Activate** or **Deactivate**. Critical infrastructure routes are protected from accidental disabling.
- **Place a Route in Development/Testing & Whitelist Stores**: Click **Mark Development** or **Mark Testing** in the Route Inspector, then open **Tenant Whitelists** (or the inline **Authorized Test Stores** panel) to select eligible stores, optional intra-store roles/users, expiration date, feature version, and testing reason.
- **Toggle In-Page Capabilities Separately**: Use the **Feature Flags** tab to control feature keys (`services.job_cards`, `analytics.advanced`, `ai.video_generation`, etc.) independently of page routing.
- **Reconcile Newly Added Codebase Routes**: Open **Discovery & Sync** (or run `npm run routes:discover`) and click **Safe Sync Registry**. New routes are added as `ACTIVE` + `PENDING_REVIEW` so live production routes are never broken during migration.
- **Emergency Rollback**: On **Overview & Health**, create pre-change snapshots and click **Rollback** on any snapshot to restore all route policies, feature flags, whitelists, and config atomically.
