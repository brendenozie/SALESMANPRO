# NON-PROFIT & COMMUNITY MANAGEMENT SYSTEM — USER ROLES & END-TO-END JOURNEYS

**Milestone:** 3/4 Planning — User Roles, Permissions & Complete Workflows

---

## 1. Role-Based Access Control Matrix

| Role | Scope | Permitted Surfaces & Capabilities | Prohibited Actions |
|---|---|---|---|
| **Public Visitor** | Public site (`/site/[slug]/nonprofit/*`) | View org profile, mission, public projects/campaigns/events/impact, submit contact/membership/volunteer applications, make donations. | Cannot view private members, donors, beneficiaries, internal docs, or admin routes. |
| **Registered Member** | Member Portal (`/site/[slug]/nonprofit/profile`) | View/update own profile, view membership status & certificate, join eligible community groups, register for events, view group announcements. | Cannot view other members' private data, donor lists, or beneficiary cases. |
| **Volunteer** | Member/Volunteer Portal | View volunteer opportunities, apply for shifts/assignments, log/view own hours, download service summary. | Cannot access beneficiary case files unless explicitly assigned as authorized case worker. |
| **Donor** | Public/Donor Portal | Donate (M-Pesa/Paystack/Card/Pledge), view own donation history & receipts, set anonymity preference. | Cannot view other donors or private org financials. |
| **Beneficiary** | Public/Beneficiary Portal | Submit assistance request, track own application status. | Cannot view other beneficiaries' records or internal case notes. |
| **Group Leader** | Group Admin (scoped to assigned group) | Approve/remove group members, post group announcements, moderate group discussions, create group events. | Cannot access org-wide finances or unrelated groups. |
| **Volunteer Coordinator** | Admin (`/admin/[slug]/volunteers`) | Review volunteer applications, create opportunities, assign volunteers to projects/shifts, record attendance & hours. | Cannot approve financial expenses or access restricted beneficiary PII. |
| **Project / Program Manager** | Admin (`/admin/[slug]/programs`, `projects`) | Create/manage programs, projects, milestones, activities, impact indicators, submit project expenses. | Cannot approve own expenses (separation of duties). |
| **Finance Officer** | Admin (`/admin/[slug]/donations`, `donors`, `finance`, `grants`) | Reconcile donations, issue receipts, manage pledges/grants, review & approve expenses, export financial reports. | Cannot access restricted beneficiary medical/safeguarding notes. |
| **Case Worker** | Admin (`/admin/[slug]/beneficiaries`) | Register beneficiaries, verify eligibility, deliver assistance, log follow-ups, close cases (within assigned caseload). | Cannot alter financial ledger or org settings. |
| **Organization Admin** | Admin (`/admin/[slug]/*`) | Full tenant configuration, RBAC role assignment, audit log review, all operational modules within `companyId`. | Strictly isolated to own `companyId`; cannot access other tenants. |

---

## 2. End-to-End Verified User Journeys

1. **Journey A — Membership Lifecycle:** Public `/site/[slug]/nonprofit/membership` application -> `NonprofitMember` (`PENDING`) + notification -> Admin `/admin/[slug]/members` review & approval -> generates `membershipNumber`, sets `ACTIVE`, logs `AuditLog` -> Member portal (`/site/[slug]/nonprofit/profile`) shows active status, membership card, and group eligibility.
2. **Journey B — Verified Donation & Receipting:** Public `/site/[slug]/nonprofit/donate` -> selects campaign/project & amount, anonymity option, payment method (M-Pesa STK / Paystack / Pledge) -> `Donation` created as `PENDING` -> **Server-side callback/verification** updates `Donation` to `SUCCESS` -> atomically increments `Campaign.currentAmount` (only on `PENDING -> SUCCESS` transition, idempotent) -> generates receipt number & `AuditLog` -> visible in Admin Donations, Donor History, and Financial Reports.
3. **Journey C — Volunteer Lifecycle:** Public `/site/[slug]/nonprofit/volunteer` application -> `VolunteerProfile` (`PENDING`) -> Coordinator `/admin/[slug]/volunteers` approves -> creates `VolunteerOpportunity` -> assigns `VolunteerAssignment` -> records attendance & `hoursLogged` -> updates Volunteer total hours & Impact metrics.
4. **Journey D — Project & Program Execution:** Admin creates `Program` -> creates `Project` linked to `Program` -> adds `ProjectMilestone`s, `ProjectMember`s, and `ImpactIndicator`s -> submits `Expense` linked to `projectId` -> Finance Officer approves `Expense` -> updates project budget utilization & impact report.
5. **Journey E — Beneficiary Assistance & Safeguarding:** Staff/Beneficiary submits assistance intake -> `Beneficiary` + `AssistanceCase` (`PENDING`) -> Case Worker assigned -> eligibility verified -> `AssistanceDelivery` recorded -> follow-up scheduled -> case closed -> **anonymized** aggregate counts feed Impact Report without exposing PII.
6. **Journey F — Community Group Engagement:** Member discovers public group on `/site/[slug]/nonprofit/groups` -> requests join (`PENDING`) -> Group Leader/Admin approves in `/admin/[slug]/community-groups` -> member sees group announcements & moderated discussion posts -> can report inappropriate content -> moderation logged in `AuditLog`.
7. **Journey G — Grant & Sponsorship Management:** Admin records `Grant` opportunity & `Sponsor` -> tracks proposal submission -> `AWARDED` -> links to `Program`/`Project` -> tracks disbursements & reporting deadlines -> exports grant utilization summary.
