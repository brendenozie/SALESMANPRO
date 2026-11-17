# NON-PROFIT & COMMUNITY MANAGEMENT SYSTEM — ARCHITECTURE REVIEW

**Milestone:** 3/4 Planning — Database, APIs, Multi-Tenancy & Integrations

---

## 1. Prisma / MongoDB Schema Strategy (Non-Destructive)

SalesmanPro uses Prisma with MongoDB (`@db.ObjectId`). All schema updates MUST be additive and non-destructive so existing production documents remain valid:

1. **Harden Existing Models:**
   - `Campaign`: Add `companyId String? @db.ObjectId`, `company Company?`, `projectId String? @db.ObjectId`, `currency String @default("KES")`, `isPublic Boolean @default(true)`, `imageUrl String?`, `cause String?`, `@@index([companyId, status])`.
   - `Donation`: Add `companyId String? @db.ObjectId`, `company Company?`, `donorName String?`, `donorEmail String?`, `isAnonymous Boolean @default(false)`, `isRecurring Boolean @default(false)`, `donationType String @default("ONE_TIME")` (`ONE_TIME`, `RECURRING`, `PLEDGE`, `IN_KIND`), `receiptNumber String?`, `verifiedAt DateTime?`, `verifiedBy String?`, `@@index([companyId, status, donationDate])`.
   - `Donor`: Keep `userId` relation backward-compatible, add `name String?`, `email String?`, `donorType String @default("INDIVIDUAL")`, `isAnonymousPreferred Boolean @default(false)`, `notes String?`, `@@index([companyId])`.
   - `Project`: Add `programId String? @db.ObjectId`, `program NonprofitProgram?`, `location String?`, `category String?`, `objectives String?`, `targetBeneficiaries Int?`.

2. **Add Dedicated Nonprofit & Community Models (all strictly scoped with `companyId String @db.ObjectId` + `@@index([companyId])`):**
   - `NonprofitOrgProfile`: Org type (`NGO`, `CBO`, `FOUNDATION`, `CHARITY`, `ASSOCIATION`, `COMMUNITY_GROUP`, `FAITH_BASED`, `SOCIAL_ENTERPRISE`), legal name, registration number, mission, vision, objectives, operating regions, safeguarding policy, Kenya DPA 2019 DPO/consent/retention config, enabled modules config.
   - `NonprofitProgram`: Programs grouping multiple `Project`s, objectives, target outcomes, budget, status.
   - `ProjectMilestone`: Milestones/deliverables linked to `Project` with due dates, completion status, progress %.
   - `NonprofitMember`: Membership applications & active members per `companyId` (`membershipNumber`, `category`, `status`, `region`, `interests`, `feeAmount`, `feePaid`, `joinedAt`, `expiresAt`, `reviewedBy`, `reviewNotes`).
   - `VolunteerProfile`, `VolunteerOpportunity`, `VolunteerAssignment`: Full volunteer lifecycle + hours logging.
   - `CommunityGroup`, `CommunityGroupMember`, `CommunityPost`: Geographical/interest groups, join requests, announcements, moderated discussions & abuse reports.
   - `Beneficiary`, `AssistanceRecord`: Protected beneficiary registry (with `consentObtained`, `isMinorOrVulnerable`, `safeguardingNotes`, `assignedCaseWorkerId`, `status`) + assistance delivery records.
   - `Grant`: Institutional grants (`funderName`, `title`, `amountRequested`, `amountAwarded`, `currency`, `status`, `deadline`, `reportingDeadline`, `projectId`, `programId`).
   - `ImpactIndicator`, `ImpactMeasurement`: Baseline, target, actual measurements linked to `Project`/`Program` with evidence & verification status.
   - `GovernanceMeeting`: Board/committee meetings, agendas, minutes, resolutions, attendance.

---

## 2. API & Tenant Isolation Architecture

- Every `/api/admin/nonprofit/*` and `/api/admin/{donations,donors,campaigns,projects,members}/*` route MUST use `withApiHandler(..., { requireAuth: true, requireTenant: true, requireRateLimit: true })`.
- Every query and mutation MUST filter by `companyId: context.companyId` and verify resource ownership before `update`/`delete`.
- All cache keys MUST use `buildTenantCacheKey(context.companyId, ...)`.
- All sensitive mutations (donation verification, membership approval, beneficiary access/delivery, expense approval, group moderation, role changes) MUST write to `AuditLog`.

---

## 3. Payment & Notification Integration Strategy

- **Payment Verification:** Reuse existing M-Pesa (`PosMpesaTransaction` / `/api/mpesa`) and Paystack flows. Donations created from public checkout start in `PENDING`; only server-side verified callbacks or authenticated Finance Officer manual bank/in-kind reconciliation can transition `Donation.status` to `SUCCESS` and increment `Campaign.currentAmount` atomically.
- **Notifications:** Wire nonprofit lifecycle events (donation receipt, membership decision, volunteer assignment) to `Notification` + `EmailConfiguration` (Nodemailer) with real delivery status logging (`EmailDeliveryLog`).
