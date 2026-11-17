# NON-PROFIT & COMMUNITY MANAGEMENT SYSTEM — GAP & RISK ANALYSIS

**Milestone:** 3 — Gap and Risk Analysis  
**Classification Legend:**  
- **A:** Already implemented and working  
- **B:** Implemented but needs improvement  
- **C:** Implemented but broken  
- **D:** Partially implemented  
- **E:** Missing essential functionality  
- **F:** Missing optional/advanced functionality  
- **G:** Architectural or security weaknesses  

---

## 1. Architectural & Security Weaknesses (Category G — Fix First)

| ID | Module | Current Implementation | Identified Gap & Root Cause | Priority | Recommended Correction |
|---|---|---|---|---|---|
| G-01 | Multi-Tenancy (`Campaign`, `Donation`) | `Campaign` and `Donation` in `prisma/schema.prisma` have no `companyId` field. | Cross-tenant data leakage; impossible to scope campaigns/donations cleanly per organization. | **P0** | Add `companyId String? @db.ObjectId` + `company Company?` + `@@index([companyId])` to `Campaign` and `Donation` (non-destructive additive schema change). |
| G-02 | Multi-Tenancy (`Donor`) | `Donor.userId` is `@unique` globally (`prisma/schema.prisma:7457`). | One user cannot be a donor to two different organizations; `companyId` is optional. | **P0** | Add `NonprofitDonor` or relax/scope donor records per `companyId` (keep `Donor` backward-compatible while adding `@@index([companyId])` and supporting external/guest donors without requiring a unique global `userId` lock). |
| G-03 | API Tenant Isolation | `donations`, `donors`, `campaigns`, `projects`, `project-members` APIs ignore `context.companyId`. | Any authenticated admin can read/modify/delete another tenant's records. | **P0** | Enforce `context.companyId` (from `withApiHandler` `requireTenant: true`) in every `where` clause and ownership check before `update`/`delete`. |
| G-04 | Mass Assignment & Validation | `PUT /api/admin/donations/[id]` spreads `...rest` into `prisma.donation.update`. | Arbitrary field overwrite (e.g., `donorId`, `transactionId`, `companyId`). | **P0** | Replace with explicit Zod schema validation and whitelisted field updates. |
| G-05 | Global Cache Keys | `admin:campaigns:*` and `buildTenantCacheKey(campaignId, ...)` in `donations`/`campaigns`. | Cached responses from Tenant A served to Tenant B. | **P0** | Always key caches by `context.companyId` (`buildTenantCacheKey(context.companyId, ...)`). |
| G-06 | RBAC & Safeguarding | `withApiHandler` only checks generic `DASHBOARD_ROLES`. | No separation between Finance Officer, Case Worker (beneficiary PII), Volunteer Coordinator, Group Leader, and Member. | **P1** | Add nonprofit role/permission checks in `lib/nonprofit/permissions.ts` + `AuditLog` recording for sensitive reads/writes. |

---

## 2. Broken Functionality (Category C)

| ID | Module | Evidence | Expected vs Actual Behavior | Priority | Recommended Correction |
|---|---|---|---|---|---|
| C-01 | Donors Admin | `app/admin/[slug]/donors/DonorManagementPage.tsx:28-46` | Expected: real tenant donors from DB. Actual: hardcoded `Alice Smith` & `Bob Johnson` mock state. | **P0** | Rewrite `DonorManagementPage.tsx` & `donors/page.tsx` to query & mutate real tenant donors via `/api/admin/donors`. |
| C-02 | Campaigns Admin | `app/admin/[slug]/campaigns/page.tsx:56` & `CampaignsClient.tsx:42,113` | Expected: load/create campaigns. Actual: calls non-existent `/api/campaigns` and expects raw array. | **P0** | Point to `/api/admin/campaigns` (or direct Prisma in SSR), fix response parsing, and scope by `companyId`. |
| C-03 | Donations Admin | `app/admin/[slug]/donations/page.tsx:77-118` & `DonationsClient.tsx:61` | Expected: load/create/refresh donations. Actual: SSR `fetch("/api/...")` fails without base URL; `data.data.map` crashes on `formatResponse` envelope. | **P0** | Use direct Prisma queries in SSR `page.tsx`, fix client fetch parsing, and reconcile `Campaign.currentAmount` transactionally. |
| C-04 | Members Admin | `app/admin/[slug]/members/MembersClient.tsx:33-35,100` | Expected: manage org members. Actual: calls non-existent `/api/users`, `/api/project-members`; edit shows `alert()`. | **P1** | Rebuild around real `NonprofitMember` lifecycle (applications, approvals, categories, renewals) + `/api/admin/members`. |
| C-05 | Nonprofit Dashboard | `app/api/admin/dashboard/nonprofit/[slug]/route.ts:104-105` | Expected: real monthly donation & volunteer trends. Actual: hardcoded `Aug`/`Sep` stubs & unscoped `campaign.count`. | **P0** | Aggregate real `Donation` and `Volunteer`/`Member` time-series scoped by `companyId`, check cache before DB queries. |
| C-06 | Public Member Profile | `app/site/[slug]/nonprofit/profile/page.tsx:116-118` & `lib/db.ts:598` | Expected: user's real donations & volunteer hours. Actual: queries `customerOrder` and falls back to `124` trees, `42` hours, `$1,250`. | **P0** | Query real `Donation`, `NonprofitMember`, `VolunteerProfile`, `VolunteerAssignment`, `EventRegistration` for the tenant; remove fake fallbacks. |
| C-07 | Public Checkout / Donate | `app/site/[slug]/nonprofit/checkout/page.tsx` | Expected: real donation flow. Actual: hardcoded `$100` shipping/card form with no backend. | **P0** | Replace with real `/site/[slug]/nonprofit/donate` & verified M-Pesa / Paystack / Pledge donation flow. |
| C-08 | Dead Menu Link | `constant/CATEGORY_MENUS.ts:4098` | Links to `/admin/[slug]/non-profit-transport-vehicles` (404). | **P1** | Fix or replace menu items in `constant/CATEGORY_MENUS.ts` to point to real Nonprofit & Community routes. |

---

## 3. Partially Implemented & Missing Essential Functionality (Categories D & E)

| ID | Module | Category | Gap Description | Priority |
|---|---|---|---|---|
| D-01 | Organization Profile | D | `Company` lacks nonprofit-specific profile fields (org type: NGO/CBO/Foundation/etc., legal reg no., mission, vision, objectives, operating regions, Kenya DPA 2019 compliance & safeguarding settings, departments/branches). | **P1** |
| D-02 | Public Website | D | Needs dynamic `/donate`, `/campaigns`, `/volunteer`, `/membership`, `/events`, `/impact`, `/groups` pages sourced from real tenant DB records. | **P1** |
| D-03 | Projects & Programs | D | Needs `Program` grouping, `ProjectMilestone`, `ProjectActivity`, budget vs `Expense` tracking, and `ImpactIndicator` linkage. | **P2** |
| E-01 | Membership Lifecycle | E | Full application -> review -> approval/rejection -> membership number -> category/dues -> renewal -> member portal. | **P1** |
| E-02 | Volunteer Management | E | Application -> approval -> opportunities -> assignments/shifts -> attendance & hours logging -> certificates. | **P1** |
| E-03 | Community Groups | E | Groups/chapters -> join requests -> group leaders -> announcements -> moderated discussions & reporting. | **P1** |
| E-04 | Beneficiary & Case Mgmt | E | Secure beneficiary registration, eligibility review, case worker assignment, assistance delivery, follow-ups, strict PII/safeguarding RBAC. | **P2** |
| E-05 | Financial & Grants | E | Verified payment webhooks -> donation receipts -> fund-restricted `Expense` approvals -> `Grant` & `Sponsor` pipeline. | **P2** |
| E-06 | Governance, Docs & M&E | E | Board/committee meetings & resolutions, categorized `Document` visibility (public vs internal), `ImpactIndicator` tracking, CSV/PDF reports. | **P3** |
