# SalesmanPro — Phase 1 Comprehensive Route & Access Control Audit

Generated at: `2026-11-22T21:44:22.957Z` (scan duration: 4197ms)

## 1. Executive Summary & Discovered Inventory Totals

| Metric | Count |
|---|---|
| Total Registered Route Entries (Pages + API Methods + Server Actions) | **3721** |
| App Router Pages (`app/**/page.*`) | **1400** |
| API Route Handler Files (`app/**/route.*`) | **1400** |
| Individual HTTP Method Handlers (GET/POST/PUT/PATCH/DELETE/etc.) | **2318** |
| Server Action Files (`"use server"`) | **3** |
| Exported Server Action Functions | **3** |
| App Router Layouts (`app/**/layout.*`) | **38** |
| Legacy Pages Router Files (`pages/`) | **0** |
| Critical Un-toggleable Infrastructure Routes | **60** |
| Routes With Server or Middleware Protection | **2654** |
| Routes With Insufficient Protection Signals | **51** |
| Routes With Module Dependencies | **335** |
| Overlapping / Duplicate Route Policy Groups | **25** |

## 2. Route Classification Breakdown (10 Required Classes)

| Classification | Count |
|---|---|
| `PUBLIC` | 875 |
| `AUTHENTICATED_USER` | 7 |
| `STORE_TENANT` | 172 |
| `ADMIN` | 1835 |
| `SUPER_ADMIN` | 120 |
| `API` | 597 |
| `INTERNAL_SYSTEM` | 24 |
| `DEVELOPMENT_TESTING` | 18 |
| `MOBILE_DESKTOP` | 52 |
| `AUTH_INFRASTRUCTURE` | 21 |

## 3. Risk Distribution

| Risk Level | Count |
|---|---|
| `LOW` | 1236 |
| `MEDIUM` | 1304 |
| `HIGH` | 1011 |
| `CRITICAL` | 170 |

## 4. Top Modules & Verticals

### By Vertical
| Vertical | Entries |
|---|---|
| `commerce` | 2048 |
| `platform` | 389 |
| `realestate` | 173 |
| `ai` | 153 |
| `logistics` | 142 |
| `education` | 140 |
| `healthcare` | 126 |
| `fitness` | 121 |
| `services` | 117 |
| `payments` | 78 |
| `marketplace` | 75 |
| `restaurant` | 34 |
| `communication` | 32 |
| `productivity` | 26 |
| `crm` | 24 |
| `mobile_desktop` | 17 |
| `compliance` | 15 |
| `payments_and_integrations` | 11 |

### Top 25 Modules
| Module | Entries |
|---|---|
| `property` | 173 |
| `ai` | 153 |
| `logistics` | 142 |
| `education` | 140 |
| `healthcare` | 126 |
| `fitness` | 121 |
| `services` | 117 |
| `payments` | 78 |
| `ghuba` | 75 |
| `admin.library` | 53 |
| `agents` | 52 |
| `pos` | 44 |
| `storefront.[slug]` | 42 |
| `restaurant` | 34 |
| `whatsapp` | 32 |
| `subscriptions` | 30 |
| `documents` | 26 |
| `clients` | 24 |
| `super-admin.route-access` | 24 |
| `admin.db` | 23 |
| `notifications` | 22 |
| `super-admin.ai` | 21 |
| `admin.dashboard` | 21 |
| `auth` | 20 |
| `storefront.events` | 20 |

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

Total flagged entries: **51** (first 60 shown below; full inventory in `data/route-access/route-inventory.json`).

| Route ID | Method | Source File | Issue | Severity |
|---|---|---|---|---|
| `page:/doctor/[slug]` | GET | `app/doctor/[slug]/page.tsx` | Authenticated page lacks server-side session check. | MEDIUM |
| `page:/patient/[slug]` | GET | `app/patient/[slug]/page.tsx` | Authenticated page lacks server-side session check. | MEDIUM |
| `api:GET:/api/access/adms` | GET | `app/api/access/adms/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:POST:/api/access/adms` | POST | `app/api/access/adms/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/admin/attendance/biometric` | POST | `app/api/admin/attendance/biometric/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:POST:/api/admin/companies-full-list/[id]/subscriptions` | POST | `app/api/admin/companies-full-list/[id]/subscriptions/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:POST:/api/admin/companies/[id]/clone` | POST | `app/api/admin/companies/[id]/clone/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:POST:/api/admin/companies/[id]/subscriptions` | POST | `app/api/admin/companies/[id]/subscriptions/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:GET:/api/admin/dashboard/educator/[slug]` | GET | `app/api/admin/dashboard/educator/[slug]/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:GET:/api/admin/dashboard/student/[slug]` | GET | `app/api/admin/dashboard/student/[slug]/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:GET:/api/admin/db/restore/progress` | GET | `app/api/admin/db/restore/progress/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:GET:/api/admin/ghuba/analytics` | GET | `app/api/admin/ghuba/analytics/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:POST:/api/admin/ghuba/capacity/adjust` | POST | `app/api/admin/ghuba/capacity/adjust/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:GET:/api/admin/ghuba/capacity/analytics` | GET | `app/api/admin/ghuba/capacity/analytics/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:GET:/api/admin/ghuba/capacity/packages` | GET | `app/api/admin/ghuba/capacity/packages/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:POST:/api/admin/ghuba/capacity/packages` | POST | `app/api/admin/ghuba/capacity/packages/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:PATCH:/api/admin/ghuba/capacity/packages` | PATCH | `app/api/admin/ghuba/capacity/packages/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:GET:/api/admin/ghuba/capacity/purchases` | GET | `app/api/admin/ghuba/capacity/purchases/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:GET:/api/admin/ghuba/search-analytics` | GET | `app/api/admin/ghuba/search-analytics/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:POST:/api/admin/impersonate/exit` | POST | `app/api/admin/impersonate/exit/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:GET:/api/admin/impersonate/exit` | GET | `app/api/admin/impersonate/exit/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:POST:/api/admin/impersonate` | POST | `app/api/admin/impersonate/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:GET:/api/admin/impersonate` | GET | `app/api/admin/impersonate/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:GET:/api/admin/marketplace-gh/payments` | GET | `app/api/admin/marketplace-gh/payments/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:GET:/api/admin/marketplace/bulk-import` | GET | `app/api/admin/marketplace/bulk-import/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | MEDIUM |
| `api:POST:/api/admin/marketplace/bulk-import` | POST | `app/api/admin/marketplace/bulk-import/route.ts` | Admin route lacks complete server-side auth or tenant isolation enforcement. | HIGH |
| `api:POST:/api/ai/mascot/actions` | POST | `app/api/ai/mascot/actions/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/approve` | POST | `app/api/ai/mascot/approve/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/chat` | POST | `app/api/ai/mascot/chat/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:GET:/api/ai/mascot/context` | GET | `app/api/ai/mascot/context/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:GET:/api/ai/mascot/conversations` | GET | `app/api/ai/mascot/conversations/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:POST:/api/ai/mascot/conversations` | POST | `app/api/ai/mascot/conversations/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/documents/execute` | POST | `app/api/ai/mascot/documents/execute/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/documents` | POST | `app/api/ai/mascot/documents/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:GET:/api/ai/mascot/settings` | GET | `app/api/ai/mascot/settings/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:PUT:/api/ai/mascot/settings` | PUT | `app/api/ai/mascot/settings/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/tasks/[id]/abort` | POST | `app/api/ai/mascot/tasks/[id]/abort/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/tasks/[id]/approve` | POST | `app/api/ai/mascot/tasks/[id]/approve/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/tasks/[id]/cancel` | POST | `app/api/ai/mascot/tasks/[id]/cancel/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/tasks/[id]/pause` | POST | `app/api/ai/mascot/tasks/[id]/pause/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/tasks/[id]/reject` | POST | `app/api/ai/mascot/tasks/[id]/reject/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/tasks/[id]/resume` | POST | `app/api/ai/mascot/tasks/[id]/resume/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:POST:/api/ai/mascot/tasks/[id]/retry` | POST | `app/api/ai/mascot/tasks/[id]/retry/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:GET:/api/ai/mascot/tasks/[id]` | GET | `app/api/ai/mascot/tasks/[id]/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:GET:/api/ai/mascot/tasks` | GET | `app/api/ai/mascot/tasks/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:POST:/api/ai/mascot/tasks` | POST | `app/api/ai/mascot/tasks/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:GET:/api/documents/templates` | GET | `app/api/documents/templates/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:GET:/api/social/callback/[platform]` | GET | `app/api/social/callback/[platform]/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:GET:/api/social/connect/[platform]` | GET | `app/api/social/connect/[platform]/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |
| `api:POST:/api/user/restore` | POST | `app/api/user/restore/route.ts` | Sensitive domain API missing detectable server-side auth check. | HIGH |
| `api:GET:/api/whatsapp/health` | GET | `app/api/whatsapp/health/route.ts` | Sensitive domain API missing detectable server-side auth check. | MEDIUM |

## 7. Overlapping / Duplicate Route Groups

Total overlapping groups detected: **25** (first 30 shown below).

| Canonical Key | Variants |
|---|---|
| `/admin/service-pos` | `/admin/[slug]/service-pos` (Overlapping normalized path); `/admin/[slug]/servicepos` (Alias spelling (/servicepos vs /service-pos)) |
| `/agent/catalog` | `/agent/[slug]/catalog` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/catalog` (Overlapping normalized path) |
| `/agent/customers` | `/agent/[slug]/customers` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/customers` (Overlapping normalized path) |
| `/agent/inventory` | `/agent/[slug]/inventory` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/inventory` (Overlapping normalized path) |
| `/agent/orders` | `/agent/[slug]/orders` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/orders` (Overlapping normalized path) |
| `/agent` | `/agent/[slug]` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]` (Overlapping normalized path) |
| `/agent/product-requests` | `/agent/[slug]/product-requests` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/product-requests` (Overlapping normalized path) |
| `/agent/sales` | `/agent/[slug]/sales` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/sales` (Overlapping normalized path) |
| `/agent/targets` | `/agent/[slug]/targets` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/targets` (Overlapping normalized path) |
| `/agent/tasks` | `/agent/[slug]/tasks` (Legacy /agent/* alias duplicated by /agents/*); `/agents/[slug]/tasks` (Overlapping normalized path) |
| `/blog` | `/blog` (Overlapping normalized path); `/site/[slug]/blog` (Overlapping normalized path) |
| `/checkout` | `/checkout` (Overlapping normalized path); `/site/[slug]/checkout` (Overlapping normalized path) |
| `/ecommerce/checkout` | `/ecommerce/checkout` (Overlapping normalized path); `/site/[slug]/ecommerce/checkout` (Overlapping normalized path) |
| `/ghuba/checkout` | `/ghuba/checkout` (Overlapping normalized path); `/site/[slug]/ghuba/checkout` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
| `/ghuba/feed` | `/ghuba/feed` (Overlapping normalized path); `/site/[slug]/ghuba/feed` (Tenant-rewritten Ghuba mirror of /ghuba/*) |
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
