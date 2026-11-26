# SalesmanPro — Phase 1 Comprehensive Route & Access Control Audit

Generated at: `2026-11-26T11:24:42.173Z` (scan duration: 102808ms)

## 1. Executive Summary & Discovered Inventory Totals

| Metric | Count |
|---|---|
| Total Registered Route Entries (Pages + API Methods + Server Actions) | **3843** |
| App Router Pages (`app/**/page.*`) | **1400** |
| API Route Handler Files (`app/**/route.*`) | **1480** |
| Individual HTTP Method Handlers (GET/POST/PUT/PATCH/DELETE/etc.) | **2440** |
| Server Action Files (`"use server"`) | **3** |
| Exported Server Action Functions | **3** |
| App Router Layouts (`app/**/layout.*`) | **36** |
| Legacy Pages Router Files (`pages/`) | **0** |
| Critical Un-toggleable Infrastructure Routes | **64** |
| Routes With Server or Middleware Protection | **2802** |
| Routes With Insufficient Protection Signals | **6** |
| Routes With Module Dependencies | **381** |
| Overlapping / Duplicate Route Policy Groups | **19** |

## 2. Route Classification Breakdown (10 Required Classes)

| Classification | Count |
|---|---|
| `PUBLIC` | 897 |
| `AUTHENTICATED_USER` | 7 |
| `STORE_TENANT` | 158 |
| `ADMIN` | 1893 |
| `SUPER_ADMIN` | 139 |
| `API` | 629 |
| `INTERNAL_SYSTEM` | 26 |
| `DEVELOPMENT_TESTING` | 19 |
| `MOBILE_DESKTOP` | 52 |
| `AUTH_INFRASTRUCTURE` | 23 |

## 3. Risk Distribution

| Risk Level | Count |
|---|---|
| `LOW` | 1288 |
| `MEDIUM` | 1313 |
| `HIGH` | 1049 |
| `CRITICAL` | 193 |

## 4. Top Modules & Verticals

### By Vertical
| Vertical | Entries |
|---|---|
| `commerce` | 2054 |
| `platform` | 439 |
| `ai` | 199 |
| `realestate` | 173 |
| `logistics` | 142 |
| `education` | 141 |
| `healthcare` | 126 |
| `fitness` | 121 |
| `services` | 117 |
| `marketplace` | 92 |
| `payments` | 78 |
| `restaurant` | 34 |
| `communication` | 32 |
| `productivity` | 26 |
| `crm` | 24 |
| `mobile_desktop` | 17 |
| `compliance` | 15 |
| `payments_and_integrations` | 13 |

### Top 25 Modules
| Module | Entries |
|---|---|
| `ai` | 199 |
| `property` | 173 |
| `logistics` | 142 |
| `education` | 141 |
| `healthcare` | 126 |
| `fitness` | 121 |
| `services` | 117 |
| `ghuba` | 92 |
| `payments` | 78 |
| `admin.library` | 53 |
| `storefront.[slug]` | 45 |
| `pos` | 44 |
| `agents` | 38 |
| `restaurant` | 34 |
| `whatsapp` | 32 |
| `subscriptions` | 30 |
| `documents` | 26 |
| `clients` | 24 |
| `benefits` | 24 |
| `super-admin.route-access` | 24 |
| `admin.db` | 23 |
| `auth` | 22 |
| `notifications` | 22 |
| `super-admin.ai` | 21 |
| `admin.dashboard` | 21 |

## 5. Critical Security Bypasses & Authorization Inconsistencies Identified

1. **`lib/actions/kra-settings.ts` (`saveKraConfiguration`)**: Unauthenticated Server Action accepting arbitrary `companyId` with zero session or tenant check (Cross-Tenant IDOR).
2. **`lib/orders/enrollement.ts` (`checkoutAndEnrollStudent`)**: Server Action trusting client-supplied `userId`, `studentId`, `consumerId`, and `companyId` without verifying NextAuth session.
3. **`lib/pdf-editor/storage/access.ts` (`getPDFSessionIdentity` line 38)**: Treats `user.role === "ADMIN"` identically to `SUPER_ADMIN`, granting every store admin cross-tenant PDF listing/project privileges.
4. **`middleware.ts` (lines 213-216)**: Accepts arbitrary `?token=` or `?auth_token=` query param without verifying token structure, allowing direct middleware bypass onto `/super-admin`, `/admin`, `/dashboards`.
5. **`app/api/admin/db/backups/cron/route.ts` (line 46)**: Allows ordinary store `ADMIN` sessions (not only `SUPER_ADMIN`) to trigger platform-wide database backups.
6. **`app/api/admin/dashboard/booking/[slug]/route.ts`**: Contains misplaced `"use server"` directive inside an API route handler and accepts `params.slug` without verifying `company.id === context.companyId`.
7. **`app/clients/[slug]/layout.tsx` & `app/clients/layout.tsx`**: Zero server-side authentication checks on client/agent portals.
8. **`app/doctor/layout.tsx` & `app/patient/layout.tsx`**: Checks session existence only without enforcing role boundaries; `/patient` is omitted from `middleware.ts` `OPERATOR_PREFIXES`.
9. **`app/pos/kds/page.tsx` & `app/pos/cfd/page.tsx` & `app/school/*`**: Missing dedicated `app/pos/layout.tsx` and `app/school/layout.tsx` route-access enforcement.
10. **`app/agent/[slug]/layout.tsx`**: Legacy broken `"use client"` async layout importing Prisma alongside 14 legacy `/agent/*` pages duplicating `/agents/*`.

## 6. Automated Static Findings — Insufficient Protection Signals

Total flagged entries: **6** (first 60 shown below; full inventory in `data/route-access/route-inventory.json`).

| Route ID | Method | Source File | Issue | Severity |
|---|---|---|---|---|
| `api:GET:/api/super-admin/store-quality/[companyId]/export` | GET | `app/api/super-admin/store-quality/[companyId]/export/route.ts` | Super Admin route missing server-side auth guard. | CRITICAL |
| `api:GET:/api/super-admin/store-quality/[companyId]` | GET | `app/api/super-admin/store-quality/[companyId]/route.ts` | Super Admin route missing server-side auth guard. | CRITICAL |
| `api:POST:/api/super-admin/store-quality/[companyId]/test` | POST | `app/api/super-admin/store-quality/[companyId]/test/route.ts` | Super Admin route missing server-side auth guard. | CRITICAL |
| `api:POST:/api/super-admin/store-quality/audit` | POST | `app/api/super-admin/store-quality/audit/route.ts` | Super Admin route missing server-side auth guard. | CRITICAL |
| `api:PATCH:/api/super-admin/store-quality/issues/[issueId]` | PATCH | `app/api/super-admin/store-quality/issues/[issueId]/route.ts` | Super Admin route missing server-side auth guard. | CRITICAL |
| `api:GET:/api/super-admin/store-quality` | GET | `app/api/super-admin/store-quality/route.ts` | Super Admin route missing server-side auth guard. | CRITICAL |

## 7. Overlapping / Duplicate Route Groups

Total overlapping groups detected: **19** (first 30 shown below).

| Canonical Key | Variants |
|---|---|
| `/admin/service-pos` | `/admin/[slug]/service-pos` (Overlapping normalized path); `/admin/[slug]/servicepos` (Alias spelling (/servicepos vs /service-pos)) |
| `/blog` | `/blog` (Overlapping normalized path); `/site/[slug]/blog` (Overlapping normalized path) |
| `/checkout` | `/checkout` (Overlapping normalized path); `/site/[slug]/checkout` (Overlapping normalized path) |
| `/ecommerce/checkout` | `/ecommerce/checkout` (Overlapping normalized path); `/site/[slug]/ecommerce/checkout` (Overlapping normalized path) |
| `/ghuba/checkout` | `/ghuba/checkout` (Overlapping normalized path); `/site/[slug]/ghuba/checkout` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/download` | `/ghuba/download` (Overlapping normalized path); `/site/[slug]/ghuba/download` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/feed` | `/ghuba/feed` (Overlapping normalized path); `/site/[slug]/ghuba/feed` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/my-benefits` | `/ghuba/my-benefits` (Overlapping normalized path); `/site/[slug]/ghuba/my-benefits` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/opportunities` | `/ghuba/opportunities` (Overlapping normalized path); `/site/[slug]/ghuba/opportunities` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/ordertracking` | `/ghuba/orderTracking` (Overlapping normalized path); `/site/[slug]/ghuba/orderTracking` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/productlist/[id]` | `/ghuba/productlist/[id]` (Overlapping normalized path); `/site/[slug]/ghuba/productlist/[id]` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/productlist` | `/ghuba/productlist` (Overlapping normalized path); `/site/[slug]/ghuba/productlist` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/rider/dashboard` | `/ghuba/rider/dashboard` (Overlapping normalized path); `/site/[slug]/ghuba/rider/dashboard` (Tenant-rewritten Ghuba mirror of /ghuba/*); `/site/[slug]/ghuba/rider/dashboard` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/rider/join` | `/ghuba/rider/join` (Overlapping normalized path); `/site/[slug]/ghuba/rider/join` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/rider/onboarding` | `/ghuba/rider/onboarding` (Overlapping normalized path); `/site/[slug]/ghuba/rider/onboarding` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/seller` | `/ghuba/seller` (Overlapping normalized path); `/site/[slug]/ghuba/seller` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/store` | `/ghuba/store` (Overlapping normalized path); `/site/[slug]/ghuba/store` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/pay/[code]` | `/pay/[code]` (Overlapping normalized path); `/site/[slug]/pay/[code]` (Overlapping normalized path) |
| `/track` | `/site/[slug]/track` (Overlapping normalized path); `/track` (Overlapping normalized path) |
