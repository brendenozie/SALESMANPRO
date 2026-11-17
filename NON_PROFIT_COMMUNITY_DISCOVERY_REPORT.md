# NON-PROFIT & COMMUNITY MANAGEMENT SYSTEM — DISCOVERY REPORT

**Platform:** SalesmanPro (Multi-Tenant Next.js 15 + Prisma + MongoDB)  
**Vertical Category:** `"Nonprofit & Community"` (`nonprofit-community` / `nonprofit@v1`)  
**Milestone:** 1 — Domain Understanding & System Discovery  
**Status:** Evidence-Backed Audit of Existing Implementation

---

## 1. Existing Architecture

SalesmanPro implements **"Nonprofit & Community"** as a vertical store category within its multi-tenant SaaS platform rather than a standalone application:

- **Vertical Resolution:** `lib/vertical-dashboard-resolver.ts` (lines 679–696) resolves any company with `templateId.startsWith("nonprofit")`, `categoryKey === "nonprofit & community"`, or `effectiveSlug === "nonprofit-community"` to `verticalKey: "nonprofit-community"`, `menuCategoryType: "Nonprofit & Community"`, and `templateId: "nonprofit@v1"`.
- **Admin Navigation:** `components/AdminLayout.tsx` (lines 249–251) maps `"nonprofit"`, `"non-profit"`, and `"nonprofit & community"` to `"Nonprofit & Community"` in `constant/CATEGORY_MENUS.ts` (lines 4018–4233).
- **Admin Dashboard:** `app/admin/[slug]/page.tsx` (lines 138, 367, 904) routes `"nonprofit & community"` and `"nonprofit-community"` to `components/admin/NonprofitDashboardClient.tsx`, fetching from `/api/admin/dashboard/nonprofit/${companyId}`.
- **Public Website & Storefront:** `components/site/layouts/NonprofitLayout/NonprofitLayout.tsx` + `body/NonProfitSite.tsx` render a Website-Builder-driven homepage (`nonprofit@v1` in `lib/website-builder/registry/content.ts:678`), paired with sub-routes under `app/site/[slug]/nonprofit/*`.
- **Database & API Layer:** Next.js App Router API routes under `app/api/admin/*` and `app/api/site/[slug]/*` backed by Prisma (`prisma/schema.prisma`, MongoDB provider) and `withApiHandler` (`lib/hooks/withApiHandler.ts`).

---

## 2. Existing Routes and Interfaces

### 2.1 Admin Routes (`app/admin/[slug]/`)
Referenced in `constant/CATEGORY_MENUS.ts:4018–4233`:
- `/admin/[slug]` — `NonprofitDashboardClient` (`components/admin/NonprofitDashboardClient.tsx`)
- `/admin/[slug]/donations` — `DonationsPage` + `DonationsClient.tsx` + `AddDonationForm.tsx`
- `/admin/[slug]/donors` — `page.tsx` + `DonorManagementPage.tsx` + `DonorForm.tsx`
- `/admin/[slug]/campaigns` — `CampaignsPage` + `CampaignsClient.tsx`
- `/admin/[slug]/projects` — `ProjectsPage` + `ProjectsClient.tsx`
- `/admin/[slug]/members` — `MembersPage` + `MembersClient.tsx`
- `/admin/[slug]/manage-events` — `AdminEventsClient.tsx` + `EventForm.tsx`
- `/admin/[slug]/categories`, `website-builder`, `media-library`, `consumers`, `salesleads`, `companyPaymentsDashboard`, `blogs`, `gallery`, `notifications`, `whatsapp-*`, `ai-*`, `transport-*`
- **Broken Menu Link:** `constant/CATEGORY_MENUS.ts:4098` links to `/admin/[slug]/non-profit-transport-vehicles`, which **does not exist** (`Test-Path` returned `False`).
- **Unlinked Existing Routes:** `/admin/[slug]/settings`, `/admin/[slug]/programs` (actually a generic `MarketListingForm` / course UI), `/admin/[slug]/documents`, `/admin/[slug]/roles`, `/admin/[slug]/staff-members`, `/admin/[slug]/finance` are not surfaced in the `"Nonprofit & Community"` menu.

### 2.2 Public Website Routes (`app/site/[slug]/nonprofit/`)
- `about/page.tsx`, `contact/page.tsx`, `gallery/page.tsx`, `categories/page.tsx`, `products/page.tsx`, `products/[id]/page.tsx`, `profile/page.tsx`
- **E-Commerce Boilerplate Leftovers:** `cart/page.tsx`, `checkout/page.tsx` (generic shipping address + raw card input with hardcoded `const total = 100`), `returns/page.tsx`, `shipping/page.tsx`, `trackorder/page.tsx`, `helpcenter/page.tsx`.
- **Missing Public Routes:** No dedicated `/donate`, `/campaigns`, `/volunteer`, `/membership`, `/beneficiaries`, `/groups`, `/impact`, or `/governance` pages.

---

## 3. Existing Modules

| Module | UI Exists | Backend Exists | Persistence Works | End-to-End Connected |
|---|---|---|---|---|
| Organization Profile | Generic `settings` | `Company` API | Yes (generic) | Partial (no NGO/CBO legal/compliance fields) |
| Public Website (`NonProfitSite`) | Yes (10 sections) | Website Builder | Yes | Partial (static/e-commerce subpages) |
| Nonprofit Admin Dashboard | Yes (`NonprofitDashboardClient`) | `/api/admin/dashboard/nonprofit/[slug]` | Partial | **Broken/Stubbed** (hardcoded charts, unscoped campaigns) |
| Donations | Yes (`DonationsClient`) | `/api/admin/donations` | Partial | **Broken** (response envelope mismatch, no tenant filter, no payment verification) |
| Donors | Yes (`DonorManagementPage`) | `/api/admin/donors` | Partial | **Broken** (UI uses hardcoded `Alice Smith`/`Bob Johnson` mock array) |
| Campaigns | Yes (`CampaignsClient`) | `/api/admin/campaigns` | Partial | **Broken** (UI calls `/api/campaigns` which does not exist; model lacks `companyId`) |
| Projects | Yes (`ProjectsClient`) | `/api/admin/projects` | Yes | Partial (no milestones/indicators/beneficiaries/budgets) |
| Members | Yes (`MembersClient`) | `/api/admin/project-members` | Partial | **Broken** (calls `/api/users`, `/api/projects`, `/api/project-members`; only lists users + project members, no membership lifecycle) |
| Events | Yes (`AdminEventsClient`) | `/api/admin/events` | Yes | Partial (shared generic event system, not linked to groups/volunteers) |
| Programs | Generic (`ProgramManagementClient`) | Store categories/listings | Generic | **Misaligned** (built for school courses/listings) |
| Volunteers | **None** | **None** | No | **Not implemented** |
| Beneficiaries & Case Mgmt | **None** | **None** | No | **Not implemented** |
| Community Groups & Discussions | **None** | **None** | No | **Not implemented** |
| Grants & Partnerships | `Sponsor` model only | None for grants | No | **Not implemented** |
| Financial Management (Nonprofit) | Generic `Expense` model | `/api/admin/expenses` | Generic | Partial (not linked to projects/grants/donations) |
| Governance & Accountability | **None** | **None** | No | **Not implemented** |
| Impact Measurement (M&E) | **None** | **None** | No | **Not implemented** |

---

## 4. Existing Database Models (`prisma/schema.prisma`)

- **Nonprofit-Specific Models:**
  - `Project` (`prisma/schema.prisma:6984`) — `id`, `name`, `description`, `startDate`, `endDate`, `status` (`ProjectStatus`), `budget`, `companyId` (optional!), `mediaUrls`, relations to `Task`, `Event`, `Donation`, `ProjectMember`.
  - `ProjectMember` (`prisma/schema.prisma:7018`) — `projectId`, `userId`, `role` (String), `@@unique([projectId, userId])`.
  - `Campaign` (`prisma/schema.prisma:7035`) — `name`, `description`, `startDate`, `endDate`, `goalAmount`, `currentAmount`, `status` (`CampaignStatus`). **CRITICAL: Missing `companyId`!**
  - `Donation` (`prisma/schema.prisma:7063`) — `donorId`, `amount`, `currency`, `donationDate`, `paymentMethod`, `notes`, `status` (`DonationStatus`), `acknowledgmentSent`, `projectId`, `campaignId`, `transactionId`, `userId`. **CRITICAL: Missing `companyId`!**
  - `Donor` (`prisma/schema.prisma:7448`) — `phoneNumber`, `companyId` (optional), `userId` (`@unique` — prevents one user from being a donor in multiple organizations!).
  - `Sponsor` (`prisma/schema.prisma:8662`) — `companyName`, `contactName`, `contactEmail`, `contactPhone`, `websiteUrl`, `logoUrl`, `status`, `companyId`.
- **Reusable Platform Models:**
  - `Company`, `User`, `Role`, `UserRole`, `AuditLog`, `Event`, `EventRegistration`, `EventTicket`, `Expense`, `Document`, `Notification`, `NotificationPreference`, `EmailConfiguration`, `WhatsAppAccount`, `Payment`, `PosMpesaTransaction`, `DirectPayLink`, `Blog`, `NewsletterSubscriber`, `NewsletterCampaign`, `Task`.

---

## 5. Existing APIs

- `GET /api/admin/dashboard/nonprofit/[slug]` (`app/api/admin/dashboard/nonprofit/[slug]/route.ts`) — Returns metrics, tasks, and **hardcoded** `monthlyDonations` and `volunteerGrowth` arrays. Queries `campaign.count` globally without `companyId`.
- `GET/POST /api/admin/donations` (`app/api/admin/donations/route.ts`) — **No `companyId` filter on `GET`**, returns all donations across all tenants. `POST` does not verify payment or tenant ownership.
- `PUT/DELETE /api/admin/donations/[id]` (`app/api/admin/donations/[id]/route.ts`) — **No tenant ownership check**, spreads `...rest` into Prisma `update` (mass assignment), does not reconcile `campaign.currentAmount`.
- `GET/POST /api/admin/donors` & `GET/PUT/DELETE /api/admin/donors/[id]` — **No `companyId` filter on `GET`**, no tenant ownership check on `[id]`.
- `GET/POST /api/admin/campaigns` & `PUT/DELETE /api/admin/campaigns/[id]` — Unscoped by `companyId`, uses global Redis cache keys (`admin:campaigns:...`).
- `GET/POST /api/admin/projects` & `app/api/admin/project-members/route.ts` — `GET` without query params returns all records across tenants; `POST` does not verify `context.companyId` against `project.companyId`.
- `GET /api/site/[slug]/me/nonprofit` (`app/api/site/[slug]/me/nonprofit/route.ts`) — Calls `getUserNonprofit` in `lib/db.ts:590` which queries `prisma.customerOrder` (e-commerce orders!) instead of `prisma.donation`, and returns hardcoded `hoursVolunteered: 0`, `treesPlanted: 0`.

---

## 6. Existing Permissions

- `lib/hooks/withApiHandler.ts` (lines 228–258) automatically enforces `requireAuth: true` and `requireTenant` for `/api/admin/*` routes when `options` is omitted or `requireTenant` is not `false`, resolving `context.companyId` via `resolveAuthorizedCompany`.
- **Critical Gap:** The existing nonprofit API routes (`donations`, `donors`, `campaigns`, `projects`, `project-members`) **ignore `context.companyId`** in their Prisma queries and mutations!
- `lib/auth/authorization.ts` defines `DASHBOARD_ROLES` (`ADMIN`, `SUPER_ADMIN`, `STAFF`, `MANAGER`, `MODERATOR`, etc.), `Role`, and `UserRole`, but **no granular nonprofit role enforcement** (e.g., Finance Officer vs Case Worker vs Volunteer Coordinator vs Group Leader vs Member) is applied on nonprofit routes.

---

## 7. Existing Integrations

- **Payments:** M-Pesa (`app/api/mpesa`, `lib/whatsapp/payments/mpesaCallbackHandler.ts`), Paystack, Stripe, `DirectPayLink` exist in SalesmanPro, **but none are connected to `Donation` or `app/site/[slug]/nonprofit/checkout/page.tsx`**.
- **Communications:** `Notification`, `EmailConfiguration` (Nodemailer), `WhatsAppAccount` (WhatsApp Cloud API), `web-push` exist, **but none are triggered by donation receipts, membership approvals, volunteer assignments, or event reminders**.
- **Media/Storage:** S3/Cloudinary signed upload pipeline (`/api/media/upload-session`) and `Document` model exist.

---

## 8. Completed Functionality (Working Today)

- Multi-tenant company resolution (`findCompanyCached`, `resolveAuthorizedCompany`) and `withApiHandler` auth/rate-limit middleware.
- Website Builder `nonprofit@v1` homepage sections (`NonProfitSite.tsx`) and layout (`NonprofitLayout.tsx`) with verified mobile scroll performance (`docs/performance/stores/nonprofit.md`).
- Generic `Event` / `EventRegistration` / `EventTicket` system (`app/admin/[slug]/manage-events`).
- Generic `Expense`, `Document`, `Role`, `AuditLog`, `Blog`, `WhatsApp` infrastructure available for reuse.

---

## 9. Partially Implemented Functionality

- **Nonprofit Dashboard:** Renders UI and fetches real `Event`/`Task`/`Donation` counts, but charts are hardcoded stubs and `Campaign` count is global.
- **Projects:** `ProjectsClient.tsx` + `/api/admin/projects` work for basic CRUD, but lack milestones, indicators, budgets/expenses linkage, and volunteer/beneficiary linkage.
- **Public Member Profile (`/site/[slug]/nonprofit/profile`):** Authenticates user, but falls back to fake numbers (`124` trees, `42` hours, `$1,250` donations) and queries `customerOrder` instead of `Donation`.

---

## 10. Missing Functionality

1. **Organization Profile & Legal/Compliance Configuration** (NGO/CBO/Foundation classification, registration number, Kenya DPA 2019 consent/retention settings, departments/branches).
2. **Complete Membership Lifecycle** (public application, approval/rejection workflow, membership categories, numbers, renewals, member self-service portal, certificates).
3. **Volunteer Management** (public application, skills/availability, opportunities, shift assignments, attendance, hours tracking, certificates).
4. **Beneficiary & Service Delivery Management** (secure registration, eligibility, case worker assignment, assistance delivery, follow-ups, safeguarding & strict PII access control).
5. **Community Groups & Engagement** (chapters/interest groups, join requests, group announcements, moderated discussions, reporting).
6. **Verified Online Donations & Fundraising** (M-Pesa/Paystack integration, webhook verification, receipts, pledges, public campaign pages).
7. **Grants, Sponsorships & Partnerships** (grant pipeline, reporting deadlines, fund allocation, partnership agreements).
8. **Governance, Impact Measurement (M&E) & Nonprofit Financial Accountability** (board meetings/resolutions, impact indicators/baselines/actuals, fund-restricted expense approvals, real reporting/exports).

---

## 11. Broken Functionality

1. **`/admin/[slug]/donors` (`DonorManagementPage.tsx`):** Displays hardcoded `Alice Smith` / `Bob Johnson` mock data instead of `donorsData`.
2. **`/admin/[slug]/campaigns` (`page.tsx` & `CampaignsClient.tsx`):** Fetches `/api/campaigns` (non-existent 404) instead of `/api/admin/campaigns`, and expects an array instead of `{ data }`.
3. **`/admin/[slug]/donations` (`page.tsx` & `DonationsClient.tsx`):** Server-side `fetch("/api/...")` fails when `NEXT_PUBLIC_API_URL` is relative, and expects `data.data` to be an array when `formatResponse` wraps it as `{ success, data: { data } }`.
4. **`/admin/[slug]/members` (`MembersClient.tsx`):** Calls non-existent `/api/users`, `/api/projects`, `/api/project-members`; edit button shows `alert(...)`.
5. **`/admin/[slug]/non-profit-transport-vehicles`:** Dead link in `constant/CATEGORY_MENUS.ts:4098`.
6. **`/site/[slug]/nonprofit/checkout/page.tsx`:** Hardcoded `$100` e-commerce shipping/card form with no submit handler or payment gateway.

---

## 12. Architectural Weaknesses

- **Missing `companyId` on `Campaign` and `Donation`:** Makes true multi-tenant isolation impossible at the database query level.
- **`Donor.userId @unique` constraint:** Prevents a single user account from donating to more than one organization on the platform.
- **Unscoped API handlers & global cache keys:** `admin:campaigns:*` and unscoped `findMany()` leak data across tenants.
- **Server Component self-fetching via relative `apiBaseUrl = "/api"`:** Fragile in SSR; direct Prisma/service calls or absolute URLs should be used.

---

## 13. Existing Reusable Components

- `lib/hooks/withApiHandler.ts` (auth, rate-limit, tenant scope, idempotency, observability)
- `lib/auth/authorization.ts` & `Role` / `UserRole` models
- `lib/whatsapp/payments/mpesaCallbackHandler.ts`, `Payment`, `PosMpesaTransaction`, `DirectPayLink`
- `Event`, `EventRegistration`, `EventTicket`, `Expense`, `Document`, `AuditLog`, `Notification`, `Task`, `Sponsor`
- `components/Modal.tsx`, `react-apexcharts`, `jspdf` + `jspdf-autotable` (for PDF receipts/certificates/reports!), `papaparse` (for CSV exports!).

---

## 14–16. Data Integrity, Security & Performance Concerns

- **Security (CRITICAL):** Cross-tenant data leakage in `GET /api/admin/donations`, `GET /api/admin/donors`, `GET /api/admin/campaigns`, `GET /api/admin/project-members`. Mass assignment (`...rest`) in `PUT /api/admin/donations/[id]`. Missing ownership checks on `[id]` `PUT`/`DELETE` routes.
- **Data Integrity (CRITICAL):** `Donation` status can be set to `SUCCESS` by client POST without payment verification; `Campaign.currentAmount` is only incremented on `POST` and never reconciled on `PUT`/`DELETE`/refund.
- **Performance:** `GET /api/admin/dashboard/nonprofit/[slug]` runs `donationAggregate` *before* checking `cacheGet`. Unbounded `findMany()` without pagination in `donations`, `donors`, `projects`.

---

## 17. Recommended Improvement Priorities

1. **Phase 1 (Foundation & Integrity):** Add `companyId` to `Campaign` and `Donation`, fix `Donor` multi-tenancy, enforce `context.companyId` on all admin APIs, fix broken SSR/client data fetching, remove hardcoded mocks/stubs, add `AuditLog` entries.
2. **Phase 2 (Core Operations):** Implement Organization Nonprofit Profile, complete Membership lifecycle + self-service portal, Volunteer management, Community Groups, and link Events/Communications.
3. **Phase 3 (Nonprofit Operations & Finance):** Connect M-Pesa/Paystack verified donation checkout + PDF receipts, Project milestones/budgets, Beneficiary & Case Management with strict RBAC/safeguarding, Expenses/Grants/Sponsors integration.
4. **Phase 4 (Governance, Impact & Reporting):** Impact indicators (M&E), Board governance, Document visibility controls, CSV/PDF reports.
