# NON-PROFIT & COMMUNITY MANAGEMENT SYSTEM — FUNCTIONAL BENCHMARK

**Milestone:** 2 — Functional Benchmark  
**Scoring Scale (0–5):**  
- `0` = Not implemented  
- `1` = UI or backend only  
- `2` = Partially implemented  
- `3` = Implemented but unreliable or incomplete  
- `4` = Functional and integrated  
- `5` = Fully verified, secure, reliable, and production-ready  

---

## 1. Module-by-Module Functional Completeness Matrix

| # | Domain / Module | Weight | Classification | Score (0–5) | Weighted Score | Evidence & Key Findings |
|---|---|---:|---|---|---:|---|
| 1 | Organization Management | 5% | Partially implemented | 2 | 0.10 | `Company` & `/admin/[slug]/settings` exist generically, but lack NGO/CBO legal type, registration number, mission/vision/objectives persistence, compliance/safeguarding config, and departments/branches. |
| 2 | Public Website | 6% | Partially implemented | 2 | 0.12 | `NonProfitSite.tsx` renders 10 Website Builder sections (`nonprofit@v1`), but `app/site/[slug]/nonprofit/*` contains e-commerce leftovers (`cart`, `returns`, `shipping`, `trackorder`) and lacks `/donate`, `/volunteer`, `/membership`, `/campaigns`, `/impact`. |
| 3 | Membership Management | 7% | Implemented but broken | 1 | 0.07 | `/admin/[slug]/members` (`MembersClient.tsx`) calls non-existent `/api/users` & `/api/project-members`, has `alert()` edit stub, and manages `ProjectMember` rather than organizational membership applications, categories, approvals, renewals, or certificates. |
| 4 | Donor Management | 5% | Implemented but broken | 1 | 0.05 | `DonorManagementPage.tsx` renders hardcoded `Alice Smith`/`Bob Johnson` mock data; `GET /api/admin/donors` lacks `companyId` filtering; `Donor.userId @unique` breaks multi-tenant donors. |
| 5 | Donations & Fundraising | 8% | Implemented but broken | 1 | 0.08 | `DonationsPage` & `CampaignsPage` fail on response shape / missing `/api/campaigns`; `Campaign` & `Donation` lack `companyId`; public `checkout/page.tsx` is a hardcoded `$100` card form with zero payment verification. |
| 6 | Project & Program Management | 9% | Partially implemented | 2 | 0.18 | `ProjectsClient.tsx` + `/api/admin/projects` support basic project CRUD, but lack milestones, indicators, budget-vs-expense tracking, and `Program` hierarchy (`/admin/[slug]/programs` is a school/course listing UI). |
| 7 | Beneficiary Management | 8% | Not implemented | 0 | 0.00 | No `Beneficiary`, `AssistanceRecord`, or `CaseWorker` models, routes, or safeguarding controls exist. |
| 8 | Volunteer Management | 6% | Not implemented | 0 | 0.00 | No `Volunteer`, `VolunteerOpportunity`, `VolunteerShift`, or hours-tracking models/routes exist (`profile/page.tsx` hardcodes `42` hours; `me/nonprofit` returns `0`). |
| 9 | Community Engagement (Groups) | 7% | Not implemented | 0 | 0.00 | No `CommunityGroup`, group membership, group announcements, or moderated discussions exist. |
| 10 | Events Management | 5% | Partially implemented | 3 | 0.15 | `Event`, `EventRegistration`, `EventTicket`, and `AdminEventsClient.tsx` work generically, but lack nonprofit group/volunteer linkage and public nonprofit event discovery integration. |
| 11 | Communication & Notifications | 5% | Backend only | 1 | 0.05 | Platform `Notification`, `EmailConfiguration`, and `WhatsAppAccount` exist, but zero nonprofit event triggers (donation receipts, membership/volunteer approvals, event reminders) are wired. |
| 12 | Financial Management | 8% | Partially implemented | 2 | 0.16 | Platform `Expense` model and `/api/admin/expenses` exist, but are not linked to nonprofit `Project`, `Campaign`, `Grant`, or fund-restricted budgets/approvals. |
| 13 | Grants & Partnerships | 4% | Backend only | 1 | 0.04 | `Sponsor` model exists (`prisma/schema.prisma:8662`), but no `Grant`, `GrantApplication`, `Partnership`, or admin UI exists for "Nonprofit & Community". |
| 14 | Governance & Staff | 4% | Partially implemented | 1 | 0.04 | Platform `Role`, `UserRole`, `staff-members` exist, but no board/trustee/meeting/minutes/resolutions/conflict-of-interest governance or nonprofit-specific RBAC exists. |
| 15 | Documents & Resources | 3% | Backend only | 1 | 0.03 | Platform `Document` model exists (`prisma/schema.prisma:8742`), but has no public-vs-internal visibility controls, categorization, or nonprofit UI. |
| 16 | Impact Measurement (M&E) | 4% | Not implemented | 0 | 0.00 | No `ImpactIndicator`, baseline/target/actual tracking, or verified impact reporting exists (`profile/page.tsx` hardcodes `124` trees planted). |
| 17 | Reporting & Analytics | 3% | Implemented but broken | 1 | 0.03 | `NonprofitDashboardClient` displays hardcoded stub charts (`Aug`/`Sep`) from `/api/admin/dashboard/nonprofit/[slug]` and unscoped `campaign.count`; no CSV/PDF export reports exist. |
| 18 | Administration & Security | 3% | Implemented but broken | 1 | 0.03 | `withApiHandler` provides auth & tenant resolution, but nonprofit APIs ignore `context.companyId`, leak cross-tenant records, allow mass assignment (`...rest`), and lack audit logging. |

---

## 2. Baseline System Score

- **Total Weighted Score:** `1.13 / 5.00` (**22.6%**)
- **Classification:** **Early Prototype / Unconnected Vertical Shell** (Not Production-Ready)

---

## 3. Critical Security, Privacy, Financial & Data-Integrity Failures

1. **Cross-Tenant Data Leakage (CRITICAL):** `GET /api/admin/donations`, `GET /api/admin/donors`, `GET /api/admin/campaigns`, and `GET /api/admin/project-members` do not filter by `context.companyId`, exposing other organizations' financial and personal records.
2. **Missing Tenant Ownership on Mutations (CRITICAL):** `PUT/DELETE /api/admin/donations/[id]`, `PUT/DELETE /api/admin/donors/[id]`, and `PUT/DELETE /api/admin/campaigns/[id]` mutate records by `id` without verifying `companyId` ownership.
3. **Unverified Donation & Financial Integrity Failure (CRITICAL):** `POST /api/admin/donations` accepts `status: "SUCCESS"` without payment verification; `PUT/DELETE` do not reconcile `Campaign.currentAmount`; public `checkout/page.tsx` has no real payment gateway.
4. **Mass Assignment Vulnerability (HIGH):** `PUT /api/admin/donations/[id]` spreads `...rest` directly into `prisma.donation.update`.
5. **Hardcoded Fake Metrics (HIGH):** `NonprofitDashboardClient` charts and `app/site/[slug]/nonprofit/profile/page.tsx` (`124` trees, `42` hours, `$1,250`) display fabricated data to users and admins.
