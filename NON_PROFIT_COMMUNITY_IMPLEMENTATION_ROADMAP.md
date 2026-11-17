# NON-PROFIT & COMMUNITY MANAGEMENT SYSTEM — IMPLEMENTATION ROADMAP

**Milestones 4–9 Execution Plan**

---

## Phase 1 (Milestone 4): Foundation, Schema & Critical Repairs
1. Extend `prisma/schema.prisma` non-destructively (`Campaign.companyId`, `Donation.companyId`, `NonprofitOrgProfile`, `NonprofitProgram`, `ProjectMilestone`, `NonprofitMember`, `Volunteer*`, `CommunityGroup*`, `Beneficiary`, `AssistanceRecord`, `Grant`, `ImpactIndicator`, `GovernanceMeeting`) and run `npx prisma generate` + `npx prisma db push` (or validate schema).
2. Create `lib/nonprofit/permissions.ts` & `lib/nonprofit/audit.ts` for role-scoped authorization and `AuditLog` persistence.
3. Repair broken existing APIs (`donations`, `donors`, `campaigns`, `projects`, `project-members`, `dashboard/nonprofit/[slug]`, `site/[slug]/me/nonprofit`) with strict `context.companyId` isolation, Zod validation, real aggregations, and cache key isolation.
4. Repair broken existing Admin UIs (`DonationsClient`, `DonorManagementPage`, `CampaignsClient`, `NonprofitDashboardClient`) and fix `constant/CATEGORY_MENUS.ts` navigation (remove dead `/non-profit-transport-vehicles` link, expose all Nonprofit & Community modules).

## Phase 2 (Milestone 5): Core Organizational & Community Operations
1. Organization Profile & Compliance Configuration (`/admin/[slug]/nonprofit-settings` + `/api/admin/nonprofit/profile`).
2. Complete Membership Lifecycle (`/admin/[slug]/members` + `/api/admin/members` + public `/site/[slug]/nonprofit/membership` + Member Portal `/site/[slug]/nonprofit/profile`).
3. Volunteer Management (`/admin/[slug]/volunteers` + `/api/admin/volunteers` + public `/site/[slug]/nonprofit/volunteer`).
4. Community Groups & Moderated Discussions (`/admin/[slug]/community-groups` + `/api/admin/community-groups` + public `/site/[slug]/nonprofit/groups`).

## Phase 3 (Milestone 6): Non-Profit Operations & Financial Accountability
1. Verified Public Donation Flow (`/site/[slug]/nonprofit/donate` + `/api/site/[slug]/donate` + `/api/site/[slug]/donate/verify`) replacing the broken e-commerce `checkout/page.tsx`, with M-Pesa/Paystack/Pledge support and PDF receipt generation.
2. Programs, Project Milestones & Budgets (`/admin/[slug]/programs`, enhanced `ProjectsClient.tsx`).
3. Beneficiary & Case Management with strict RBAC & safeguarding (`/admin/[slug]/beneficiaries` + `/api/admin/beneficiaries`).
4. Grants, Sponsorships & Nonprofit Expenses (`/admin/[slug]/grants` + `/api/admin/grants`, linking `Expense` to projects/grants).

## Phase 4 (Milestone 7): Impact Measurement, Governance & Reporting
1. Impact Measurement & M&E (`/admin/[slug]/impact` + `/api/admin/impact` + public `/site/[slug]/nonprofit/impact`).
2. Governance & Document Visibility (`/admin/[slug]/governance` + `/api/admin/governance`).
3. Unified Reporting & CSV/PDF Exports (`/admin/[slug]/nonprofit-reports`).

## Phase 5 (Milestones 8 & 9): Comprehensive Testing & Final Acceptance
1. Unit, integration, tenant-isolation, authorization, and E2E verification suite (`tests/nonprofit-community-system.test.ts`).
2. Production build verification (`npm run build` / TypeScript check).
3. Produce `NON_PROFIT_COMMUNITY_TEST_REPORT.md` and `NON_PROFIT_COMMUNITY_FINAL_ACCEPTANCE_REPORT.md`.
