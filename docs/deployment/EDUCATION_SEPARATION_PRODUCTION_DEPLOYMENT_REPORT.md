# PHASE 4 — PRODUCTION DEPLOYMENT RECONCILIATION, PRISMA CLIENT SYNCHRONIZATION & FINAL RUNTIME VERIFICATION REPORT

**Target Server:** `161.97.149.171` (`/var/www/salesmanpro`)  
**PM2 Application:** `salesmanpro` (cluster) + background workers  
**Database:** `mongodb://127.0.0.1:27017/salesmanprodb?replicaSet=rs0&directConnection=true`  
**Report Date:** 2026-11-16

---

## 1. Development & Production Commit Comparison

| Environment | Commit Hash | Description |
| :--- | :--- | :--- |
| Previous Production Release | `399c53f3957a564791f9029b184043078894ee07` | Pre-Education-Separation baseline (`educationModel` absent in schema) |
| Education Separation Release | `8e764db2ad3f217fe2fe336189e6de60517fe3bb` | Initial Education Separation & Course Builder release |
| **Active Production Release (`/var/www/salesmanpro/current`)** | **`950d4c7f42a62b89de9acaaaf7233f39a4aa83f7`** | **Education Separation + Multi-gateway course checkout** (`educationModel` present in `prisma/schema.prisma` & bundled `@prisma/client`) |
| Local & `origin/main` HEAD | `6fc080c5a59d108d694c6ef9dfc7e3f3b523c69a` | Latest commit on `origin/main` including TypeScript type-safety fixes & QA tenant privacy flag |

---

## 2. TypeScript Diagnostic Resolution

All reported IDE/TypeScript diagnostics were investigated independently (not dismissed as IDE cache):

1. **Prisma Client Types (`EducationModel`, `Company.educationModel`, `CourseCertificate`, `CourseEnrollment.userId`, `OfflinePrismaClient`):**
   - `OfflinePrismaClient` in `server/db/prismadb.ts` is defined as `PrismaClient & { ... }`, so regenerating `@prisma/client` via `npx prisma generate` automatically updates both standard and offline Prisma types.
   - IDE errors on these symbols occur only when the IDE TypeScript server holds a pre-`prisma generate` cache (`TypeScript: Restart TS Server` reloads them).
2. **`lib/ai/mascot/types.ts` (Genuine Fix):**
   - Added `"lms"` to `MascotModule` (matching `lms:manage_courses` in `lib/ai/mascot/capabilityRegistry.ts`).
   - Added `requiresConfirmation?: boolean;` to `MascotCapability`.
3. **`lib/ai/types.ts` (Genuine Fix):**
   - Added all school authorization error codes used in `lib/school/schoolAuthContext.ts` to `AIErrorCode`: `"SCHOOL_TENANT_NOT_FOUND"`, `"UNAUTHORIZED_STUDENT"`, `"UNAUTHORIZED_PARENT"`, `"UNAUTHORIZED_EDUCATOR"`, `"UNAUTHENTICATED"`, `"FORBIDDEN_ACTOR_OVERRIDE"`, `"USER_NOT_FOUND"`, `"CROSS_TENANT_FORBIDDEN"`, `"FORBIDDEN_SCHOOL_ROLE"`, `"FORBIDDEN_COURSE_ACCESS"`, `"FORBIDDEN_PARENT_ACCESS"`, `"FORBIDDEN_CHILD_RECORD"`, `"FORBIDDEN_STUDENT_RECORD"`.
4. **`lib/school/schoolAuthContext.ts` (Genuine Fix):**
   - Fixed line 441 from `dbUser.staffProfile.status === "ACTIVE"` to `dbUser.staffProfile.employmentStatus === "ACTIVE"` (matching `EmploymentStatus` in `prisma/schema.prisma`).
5. **`app/admin/[slug]/course-builder/page.tsx` (Genuine Fix):**
   - Fixed nullable `Course.code` serialization: `code: c.code || undefined` to match `BuilderCourse.code?: string`.

---

## 3. Prisma Client Generation Results

- **Authoritative Generation Process:**
  - Standard & `OfflinePrismaClient`: `npx prisma generate` (Prisma `v5.22.0`).
  - Worker TypeScript compilation: `npx tsc --project tsconfig.worker.json` → **exit code 0** (0 errors).
  - Next.js production build: `npm run build` (`next build --no-lint`) → compiled and completed all 801 routes.
  - Standalone bundling (`scripts/pack-standalone.js`): requires `STANDALONE=true` (as set in `.github/workflows/deploy.yml`).

---

## 4. Production Database Schema & Index Verification (`salesmanprodb`)

### 4.1 Index Investigation
- Inspection of `salesmanprodb` on `161.97.149.171` showed `Company`, `Course`, `CourseEnrollment`, and `CourseCertificate` initially carried only `_id_` indexes (so `Company_domain_key` was not present on production `salesmanprodb`, whereas local `SALESMANDB` had duplicate `domain: null` documents blocking `prisma db push`).
- No existing indexes were dropped or weakened.

### 4.2 Safe Education Indexes Applied on `salesmanprodb`
Created non-destructively via `mongosh`:
- `Course_companyId_code_key` (`{ companyId: 1, code: 1 }`, `unique: true, sparse: true`)
- `CourseEnrollment_userId_idx` (`{ userId: 1 }`)
- `CourseEnrollment_consumerId_idx` (`{ consumerId: 1 }`)
- `CourseCertificate_certificateNo_key` (`{ certificateNo: 1 }`, `unique: true`)
- `CourseCertificate_companyId_idx` (`{ companyId: 1 }`)
- `CourseCertificate_courseId_idx` (`{ courseId: 1 }`)
- `CourseCertificate_userId_idx` (`{ userId: 1 }`)
- `CourseCertificate_studentId_idx` (`{ studentId: 1 }`)

### 4.3 Production Prisma Client Runtime Check
Executed directly inside `/var/www/salesmanpro/current` (`/var/www/salesmanpro/releases/950d4c7f42a62b89de9acaaaf7233f39a4aa83f7`) with production `.env`:
```json
{
  "mm": { "name": "Mount Moriah International School", "educationModel": "SCHOOL", "educationModules": ["school"] },
  "sh": { "name": "School Head", "educationModel": "SCHOOL", "educationModules": ["school"] },
  "apex": { "name": "Apex Digital Academy", "educationModel": "ONLINE_COURSES", "educationModules": ["online-courses"], "hasWebsite": false, "showOnGhuba": false },
  "certs": 1,
  "enrs": 2
}
```

---

## 5. Deployment Procedure & PM2 Worker Verification

- **Established Release Process (`.github/workflows/deploy.yml` + `deploy/deploy-release.sh`):**
  - Builds standalone bundle on `ubuntu-latest` (`STANDALONE=true`), runs `node scripts/pack-standalone.js`, packages `release-<sha>.tar.gz`, transfers to `/var/www/salesmanpro/releases/archives/`, extracts to `/var/www/salesmanpro/releases/<sha>`, links `/var/www/salesmanpro/shared/.env` and `/var/www/salesmanpro/shared/uploads`, atomically switches `/var/www/salesmanpro/current`, reloads PM2, and probes `http://127.0.0.1:3000/api/health?type=liveness`.
- **Active Release:** `/var/www/salesmanpro/releases/950d4c7f42a62b89de9acaaaf7233f39a4aa83f7` (`grep -c educationModel prisma/schema.prisma` = `1`).
- **PM2 Cluster & Worker Status:**
  - `salesmanpro` (cluster ID `10`, PID `916128`): `online` (`uptime: 55m`, `0%` CPU, `2.7gb`)
  - `salesmanpro` (cluster ID `11`, PID `916140`): `online` (`uptime: 55m`, `0%` CPU, `2.6gb`)
  - `ai-job-worker` (PID `916238`): `online` (`uptime: 55m`)
  - `ssl-worker` (PID `916190`): `online` (`uptime: 55m`)
- **Health Endpoint:** `GET http://127.0.0.1:3000/api/health?type=liveness` → `HTTP/1.1 200 OK` `{"status":"ALIVE","timestamp":"2026-11-16T10:16:51.929Z","serverId":"server-01","uptimeSeconds":3329}`.

---

## 6. Runtime API & Dashboard Verification

| Endpoint / Route | Observed Result | Interpretation |
| :--- | :--- | :--- |
| `/admin/educational-online-courses` | `307 -> /signin?callbackUrl=...` | Protected by NextAuth session middleware (no 500 / crash) |
| `/admin/school-head` | `307 -> /signin?callbackUrl=...` | Protected by NextAuth session middleware |
| `/admin/online-courses-academy` | `307 -> /signin?callbackUrl=...` | Protected by NextAuth session middleware |
| `/admin/online-courses-academy/course-builder` | `307 -> /signin?callbackUrl=...` | Protected by NextAuth session middleware |
| `/api/lms/certificates` (unauthenticated) | `401` | Auth guard active (no 500 / Prisma error) |
| `pm2 logs salesmanpro --lines 15` | Zero education/Prisma schema errors | Only unrelated pre-existing `ReferenceError: window is not defined` on legacy `bikeecommerce`/`automotive` pages and `P2023` on `/api/search` |

---

## 7. Production Data Safety (`Apex Digital Academy`)

- `Apex Digital Academy` (`slug: online-courses-academy`, ID `6afabbf80710a8196dd805e5` / `6afabbf8...`) was updated on `salesmanprodb` (and in `scripts/seed-online-courses-tenant.ts`) to:
  - `hasWebsite: false`
  - `showOnGhuba: false`
- This ensures it is **not** exposed on the public Ghuba marketplace or public storefront listings while remaining accessible as a controlled QA tenant under `/admin/online-courses-academy`.
- Test learners (`learner1@apexacademy.test`, `learner2@apexacademy.test`) and certificate (`CERT-APEX-018838`) remain isolated to this QA tenant.

---

## 8. Rollback Readiness

1. **Application Rollback (Instant):**
   - Previous releases `8e764db2ad3f217fe2fe336189e6de60517fe3bb` and `399c53f3957a564791f9029b184043078894ee07` remain in `/var/www/salesmanpro/releases/`.
   - Switching `/var/www/salesmanpro/current` back and running `pm2 reload /var/www/salesmanpro/current/ecosystem.config.js --only salesmanpro --update-env` restores the prior release in seconds.
2. **Database Rollback:**
   - Durable pre-migration snapshot stored in `prisma/snapshots/education-migration-snapshot-1794778129929.json` and `prisma/snapshots/education-migration-snapshot-1794816750807.json`.

---

## 9. Outstanding Risks & Follow-Ups

1. **CI Release Alignment:** `origin/main` HEAD (`6fc080c5a59d108d694c6ef9dfc7e3f3b523c69a`) is one commit ahead of the currently active release (`950d4c7f42a62b89de9acaaaf7233f39a4aa83f7`) and will automatically roll out once the GitHub Actions `deploy.yml` job completes.
2. **5 Staging Tenants:** `Mount Moriah International School2`, `Mount Moriah International School3`, `Cheptulu School`, `Checptulu School2`, and `Cheptulu School3` remain `educationModel: null` (0 transactional records) pending explicit confirmation.
3. **Interactive Browser QA:** Unauthenticated HTTP checks verified `307` auth redirects and `401` API guards; authenticated browser verification of `/admin/educational-online-courses` (`PrincipalDashboard`) and `/admin/online-courses-academy/course-builder` should be performed with an active admin session.
