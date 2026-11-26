# SALESMANPRO — REGRESSION & RE-CERTIFICATION TEST PLAN

**Date:** 2026-11-26  
**Objective:** Guarantee that every repair batch in Phase 4 resolves its target defect without breaking any other theme, role permission, payment flow, or Ghuba Marketplace.

---

## 1. Mandatory Automated Gates (Run After Every Batch)

```powershell
npm run test:theme-ecosystem
npm run test:route-access
npm run test:api-hardening
npm run test:seo
npm run test:ghuba-fulfillment
```

## 2. New Security & Payment Regression Tests Required (Batch 1)

1. **Event Checkout Auth & Tenant Gate:**
   - Unauthenticated `POST /api/events/checkout` with `paymentMethod: "cash"` -> MUST return `401`.
   - Authenticated Customer (`USER`/`CONSUMER`) sending `paymentMethod: "pos"` -> MUST return `403`.
   - Caller submitting `ticketId` from Event B while `eventId` is Event A -> MUST return `400`/`404`.
2. **Admin Companies Platform Gate:**
   - Tenant A `ADMIN` calling `GET /api/admin/companies` -> MUST return `403`.
   - Tenant A `STAFF` calling `GET /api/admin/companies` -> MUST return `403`.
   - `SUPER_ADMIN` calling `GET /api/admin/companies` -> MUST return `200`.
3. **Parent Dashboard IDOR Gate:**
   - Parent A calling `GET /api/admin/dashboard/parent/[slug]?userId=<ParentB>` -> MUST return `403`.
   - Tenant A Admin calling `GET /api/admin/dashboard/parent/<TenantBSlug>?userId=<ParentB>` -> MUST return `403`.
4. **Course Curriculum & Event Admin Tenant Gate:**
   - `GET /api/admin/courses/[id]/curriculum` returns `200` for owning tenant and `404` for cross-tenant `id`.
   - `PUT /api/admin/company-events/[eventId]` rejects cross-tenant `eventId` and strips `companyId` from body.
5. **Till Payment Cross-Tenant Gate (Pending Ghuba Approval):**
   - Tenant A `ADMIN` calling `POST /api/payments/till/admin-confirm` with Tenant B `orderId` -> MUST return `403`.

## 3. Live Browser & Parity Re-Certification Checks (Playwright)

- Re-run Playwright audit against production build (`next start`) across all 56 non-Ghuba themes:
  - `HTTP 200` on `/site/{slug}`
  - Zero console/page errors and zero broken `<img>` elements
  - `CLS <= 0.1`, `LCP <= 2.5s`, `TTFB <= 800ms`
  - Zero horizontal overflow at `375px`, `768px`, `1440px`
  - Direct unauthenticated `/admin/{slug}` redirects to `/signin`
- Verify **0 dead sidebar links** via `audit_admin_menus.ts`.
- Verify **zero git diff** under `app/ghuba/**`, `app/site/[slug]/ghuba/**`, `components/site/layouts/GhubaLayout/**`, and `app/api/ghuba/**`.
