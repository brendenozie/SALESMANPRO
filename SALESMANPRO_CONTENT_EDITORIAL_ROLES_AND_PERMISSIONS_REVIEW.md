# SALESMANPRO CONTENT EDITORIAL ROLES AND PERMISSIONS REVIEW
**Phase 0 — Baseline Assessment, Functional Verification & Upgrade Recommendations**  
**Audit Mode:** Strict Read-Only Investigation

---

## 1. Executive Summary
SalesmanPro defines a granular 20-action editorial RBAC matrix in `lib/blog/permissions.ts` covering `SUPER_ADMIN`, `ADMIN`, `EDITORIAL_MANAGER`, `EDITOR`, `WRITER`, `CONTRIBUTOR`, `SOCIAL_MANAGER`, `MODERATOR`, `ANALYST`, and `STAFF`. However, **a critical role mismatch between `lib/blog/permissions.ts` and `lib/auth/authorization.ts`** blocks dedicated editorial roles from `withApiHandler`-protected routes, and several lifecycle/comment endpoints skip or bypass RBAC checks.

---

## 2. Role & Permission Verification Matrix

| Role / Check | `lib/blog/permissions.ts` | `lib/auth/authorization.ts` (`DASHBOARD_ROLES`) | Verified Enforcement |
|---|---|---|---|
| `SUPER_ADMIN`, `ADMIN` | Full editorial + publish + delete | Included (`L7-27`) | Enforced on `/api/admin/[slug]/blogs/*` |
| `EDITORIAL_MANAGER`, `EDITOR`, `WRITER`, `CONTRIBUTOR`, `SOCIAL_MANAGER`, `ANALYST` | Defined (`L46-96`) | **MISSING from `DASHBOARD_ROLES`** | **Blocked (403)** by `withApiHandler` (`lib/hooks/withApiHandler.ts:208-210`) unless `user.companyId` / `hasTenantAccess` is set |
| `STAFF` / `STAFF_MEMBER` | Limited create/edit own | Included | Enforced via `canMutateArticle` on `post-blog`, but bypassed on `editorial_comment` |
| `MODERATOR` | `MODERATE_COMMENTS` | Not checked | Enforced on `/api/admin/[slug]/blog-comments` (`L25-31`) |

---

## 3. Detailed Findings

### RBAC-001 — Editorial Roles Missing from `DASHBOARD_ROLES` in `lib/auth/authorization.ts`
- **Finding ID:** RBAC-001
- **Severity:** High
- **Current behavior:** `lib/blog/permissions.ts:46-96` defines `EDITORIAL_MANAGER`, `EDITOR`, `WRITER`, `CONTRIBUTOR`, `SOCIAL_MANAGER`, and `ANALYST`. However, `lib/auth/authorization.ts:7-27` (`DASHBOARD_ROLES`) omits all six of these roles. Any API route wrapped in `withApiHandler` (such as `app/api/admin/post-blog/route.ts` and `app/api/admin/dashboard/blog/[slug]/route.ts`) calls `canAccessDashboard(context.user)` (`lib/hooks/withApiHandler.ts:208-210`), rejecting those roles with HTTP 403 if they lack `user.companyId` or `hasTenantAccess`.
- **Exact evidence and file references:** `lib/blog/permissions.ts:46-96`; `lib/auth/authorization.ts:7-27, 60-68`; `lib/hooks/withApiHandler.ts:208-210`.
- **Verification method:** Cross-reference of role lists in `permissions.ts` and `authorization.ts`.
- **Root cause:** Editorial roles were added to `lib/blog/permissions.ts` without registering them in `DASHBOARD_ROLES`.
- **Business impact:** Dedicated writers, editors, and analysts cannot save articles via `AddBlogModal` (`/api/admin/post-blog`) or view dashboard metrics.
- **Recommendation:** Add `EDITORIAL_MANAGER`, `EDITOR`, `WRITER`, `CONTRIBUTOR`, `SOCIAL_MANAGER`, `MODERATOR`, and `ANALYST` to `DASHBOARD_ROLES` in `lib/auth/authorization.ts` (keeping `isConsumerOnlyAccount` strict for consumers/customers) and migrate `AddBlogModal` to `/api/admin/[slug]/blogs`.
- **Existing infrastructure to reuse:** `lib/auth/authorization.ts`, `lib/blog/permissions.ts`.
- **Dependencies:** None.
- **Risks:** Ensure `canAccessCompanyAdmin` still verifies tenant membership (`companyId` or `UserRole` assignment) so an `EDITOR` from Tenant A cannot access Tenant B.
- **Acceptance criteria:** Users with `WRITER`, `EDITOR`, `EDITORIAL_MANAGER`, `CONTRIBUTOR`, `ANALYST` roles for a company can access their assigned endpoints without 403 errors.
- **Priority:** P1
- **Confidence level:** High

### RBAC-002 — Lifecycle & Editorial Comment RBAC Bypasses
- **Finding ID:** RBAC-002
- **Severity:** High
- **Current behavior:**
  1. `lib/blog/lifecycle.ts:89`: `if (requiredPerm && actorRole && !hasEditorialPermission(actorRole, requiredPerm))` — if `actorRole` is falsy/undefined, the permission check is **silently skipped** instead of failing closed.
  2. `app/api/admin/[slug]/blogs/[id]/route.ts:161-173`: `PATCH` with `action === "editorial_comment"` performs **no** `hasEditorialPermission` check and allows empty `content`.
  3. `app/api/admin/[slug]/blogs/route.ts:120-122`: `POST` downgrades `PUBLISHED` -> `SUBMITTED` if the user lacks `PUBLISH_ARTICLE`, but **does not** downgrade `SCHEDULED` if the user lacks `SCHEDULE_ARTICLE`.
  4. `app/api/cron/blogs/publish/route.ts:24-32`: Accepts a hardcoded fallback secret (`"salesmanpro-cron-secret-key-2026"`) and allows **any** store `ADMIN` (not just `SUPER_ADMIN`) to trigger `executeScheduledPublications()` across **all tenants** when `companyId` is omitted.
- **Exact evidence and file references:** `lib/blog/lifecycle.ts:89`; `app/api/admin/[slug]/blogs/[id]/route.ts:161-173`; `app/api/admin/[slug]/blogs/route.ts:120-122`; `app/api/cron/blogs/publish/route.ts:24-32`.
- **Verification method:** Line-by-line inspection of permission guards.
- **Root cause:** Fail-open `actorRole` guard and missing permission checks on secondary actions.
- **Business impact:** Unauthorized contributors can schedule posts, post empty editorial notes, or (as a store `ADMIN`) trigger cross-tenant scheduled publishing/expiration; hardcoded cron secret poses a production security risk.
- **Recommendation:** Fail closed in `transitionBlogStatus` when `actorRole` is missing; add `CREATE_CONTENT`/`REVIEW_ARTICLE` check + non-empty validation on `editorial_comment`; downgrade `SCHEDULED` -> `SUBMITTED` without `SCHEDULE_ARTICLE`; remove hardcoded `CRON_SECRET` fallback and restrict global cron execution to `SUPER_ADMIN` or valid `CRON_SECRET`.
- **Existing infrastructure to reuse:** `hasEditorialPermission` (`lib/blog/permissions.ts:102-110`).
- **Dependencies:** None.
- **Risks:** Ensure `CRON_SECRET` is configured in production environment variables before removing fallback.
- **Acceptance criteria:** All lifecycle transitions and editorial actions fail closed without explicit role permission; cron endpoint cannot be abused cross-tenant.
- **Priority:** P0 / P1
- **Confidence level:** High

