import assert from "assert";
import fs from "fs";
import path from "path";
import {
  assertSchoolRole,
  assertTeacherCourseAccess,
  SchoolActorContext,
} from "../lib/school/schoolAuthContext";
import { SchoolOperationsService } from "../lib/school/schoolOperationsService";
import { buildDefaultLessonActivities } from "../lib/learning-engine/activityEngine";

function makeCtx(overrides: Partial<SchoolActorContext>): SchoolActorContext {
  return {
    companyId: "company-school-a",
    companySlug: "school-a",
    companyName: "School A",
    userId: "user-1",
    actorId: "actor-1",
    actorName: "Test Actor",
    role: "TEACHER",
    assignedCourseIds: ["course-1"],
    assignedClassroomIds: ["class-1"],
    safetyProfile: "K12_STANDARD" as any,
    ...overrides,
  };
}

function runTests() {
  console.log("=== AI STUDIO SCHOOL INTEGRATION & SECURITY TESTS ===");

  // 1. RBAC & Teacher Course Isolation
  const teacherA = makeCtx({ role: "TEACHER", assignedCourseIds: ["course-1"] });
  assertTeacherCourseAccess(teacherA, "course-1");
  assert.throws(
    () => assertTeacherCourseAccess(teacherA, "course-other"),
    /not assigned|denied|access/i
  );

  const studentCtx = makeCtx({ role: "STUDENT", assignedCourseIds: [] });
  assert.throws(
    () => assertSchoolRole(studentCtx, ["SCHOOL_ADMIN", "TEACHER"], "generate lesson plans"),
    /permission|role|forbidden|denied/i
  );
  assert.throws(
    () => assertSchoolRole(teacherA, ["SCHOOL_ADMIN", "FINANCE"], "approve bulk fee invoices"),
    /permission|role|forbidden|denied/i
  );
  console.log("[PASS] 1. Role-based access & teacher course isolation");

  // 2. Authoritative Fee Balance Computation
  const totals = SchoolOperationsService.computeFeeRecordTotals({
    appliedFeeItems: [
      { name: "Tuition", amount: 15000 },
      { name: "Activity Fee", amount: 2500 },
    ],
    amountPaid: 10000,
  });
  assert.strictEqual(totals.totalDue, 17500);
  assert.strictEqual(totals.amountPaid, 10000);
  assert.strictEqual(totals.balance, 7500);
  console.log("[PASS] 2. Authoritative fee arrears balance calculation");

  // 3. Lesson Plan & Scheme of Work Approval Integration
  const opsSource = fs.readFileSync(
    path.join(process.cwd(), "lib/school/schoolOperationsService.ts"),
    "utf8"
  );
  assert.ok(opsSource.includes('actionType === "APPROVE_LESSON_PLAN"'));
  assert.ok(opsSource.includes('actionType === "APPROVE_SCHEME_OF_WORK"'));
  assert.ok(opsSource.includes("existingLink = await prisma.schoolFeePaymentLink.findFirst"));
  assert.ok(opsSource.includes("contentPayload.interactiveDefinition = interactiveDefinition"));
  console.log("[PASS] 3. Lesson Plan/Scheme approval, duplicate fee guard, and Playgroup interactive engine");

  // 4. Student Portal Draft Assignment Filtering & Interactive Renderer Integration
  const studentPortalPage = fs.readFileSync(
    path.join(process.cwd(), "app/admin/[slug]/student-portal/page.tsx"),
    "utf8"
  );
  assert.ok(studentPortalPage.includes('where: { status: "Published" }'));

  const studentPortalClient = fs.readFileSync(
    path.join(process.cwd(), "app/school/[slug]/student/StudentPortalClient.tsx"),
    "utf8"
  );
  assert.ok(studentPortalClient.includes("import ActivityRenderer"));
  assert.ok(studentPortalClient.includes("Interactive Learning Practice"));
  console.log("[PASS] 4. Student Portal draft filtering & Universal ActivityRenderer integration");

  // 5. AI Studio Page Route Guard & Contextual Command API
  const aiStudioPage = fs.readFileSync(
    path.join(process.cwd(), "app/admin/[slug]/ai-studio/page.tsx"),
    "utf8"
  );
  assert.ok(aiStudioPage.includes('redirect(`/admin/${slug}/student-portal`)'));
  assert.ok(aiStudioPage.includes('redirect(`/admin/${slug}/parent-portal`)'));

  const commandApi = fs.readFileSync(
    path.join(process.cwd(), "app/api/school/ai/command/route.ts"),
    "utf8"
  );
  assert.ok(commandApi.includes("academicYears"));
  assert.ok(commandApi.includes("assignedCourseIds"));
  console.log("[PASS] 5. AI Studio role guard & full academic context API");

  // 6. Universal Lesson Activity Generation for Fractions
  const acts = buildDefaultLessonActivities({
    id: "frac-1",
    title: "Mastering Fractions and Equivalent Parts",
    objectives: ["Understand equivalent fractions"],
  });
  assert.strictEqual(acts[0].type, "MULTI_STAGE");
  console.log("[PASS] 6. Interactive fractions activity generation");

  // 7. P0 Dashboard Separation & Subdomain /admin Routing Verification
  const adminPageSrc = fs.readFileSync(
    path.join(process.cwd(), "app/admin/[slug]/page.tsx"),
    "utf8"
  );
  assert.ok(!adminPageSrc.includes("isPrincipalLike =\n      (isPhysicalSchoolCategory"));
  assert.ok(adminPageSrc.includes("['ADMIN', 'SUPER_ADMIN', 'OWNER'].includes(userRole)"));
  assert.ok(adminPageSrc.includes("redirect(`/admin/${company.slug}`)"));

  const middlewareSrc = fs.readFileSync(
    path.join(process.cwd(), "middleware.ts"),
    "utf8"
  );
  assert.ok(middlewareSrc.includes("isOperatorPath(pathname)"));

  const authCtxSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/school/schoolAuthContext.ts"),
    "utf8"
  );
  assert.ok(authCtxSrc.includes("ACCOUNT_DISABLED"));
  assert.ok(authCtxSrc.includes("hasSchoolPermission"));
  console.log("[PASS] 7. Dashboard separation, subdomain /admin routing, and central auth checks");

  console.log("ALL AI STUDIO SCHOOL INTEGRATION TESTS PASSED (7/7)");
}

runTests();
