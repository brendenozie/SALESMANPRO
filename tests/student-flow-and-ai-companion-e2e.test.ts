import assert from "node:assert";
import prisma from "../server/db/prismadb";
import { GET as getStudentDashboardApi } from "../app/api/admin/dashboard/student/[slug]/route";
import { resolveSchoolActorContext } from "../lib/school/schoolAuthContext";
import { StudentLearningCompanionService } from "../lib/school/studentLearningCompanionService";
import { getOnlineLearnerDashboardData } from "../lib/lms/lmsService";

async function runE2ETest() {
  console.log("=== STUDENT FLOW & AI COMPANION END-TO-END VERIFICATION ===");

  const schoolSlug = "educational-online-courses";
  const onlineAcademyId = "6afa2b4938f797e890d1b65a";

  // 1. Find a real school student (or create a temporary user-linked student)
  const school = await prisma.company.findUnique({
    where: { slug: schoolSlug },
    select: { id: true, name: true },
  });
  assert.ok(school, "Expected school tenant to exist");

  const sampleStudent = await prisma.student.findFirst({
    where: { companyId: school.id },
    select: {
      id: true,
      userId: true,
      admissionNumber: true,
      loginCode: true,
      firstName: true,
      lastName: true,
    },
  });
  assert.ok(sampleStudent, "Expected at least one student in school tenant");

  // 2. Verify School Student AI Companion Auth Context & Profile Load
  const ctx = await resolveSchoolActorContext({
    slug: schoolSlug,
    studentId: sampleStudent.id,
    admissionNumber: sampleStudent.admissionNumber,
    studentLoginCode: sampleStudent.loginCode,
    actorRoleHint: "STUDENT",
  });
  assert.strictEqual(ctx.role, "STUDENT");
  assert.strictEqual(ctx.safetyProfile, "SCHOOL_STUDENT_SOCRATIC");

  const profile = await StudentLearningCompanionService.getStudentLearningProfile(
    ctx,
    sampleStudent.id
  );
  assert.strictEqual(profile.studentId, sampleStudent.id);
  assert.ok(profile.level >= 1, "Expected valid companion level >= 1");
  console.log(
    `[PASS] 1. School Student AI Companion profile loaded (${profile.studentName}, Level ${profile.level}, ${profile.xp} XP)`
  );

  // 3. Verify Socratic Anti-Cheating Guardrail on AI Companion Interaction
  const socraticRes = await StudentLearningCompanionService.interactWithCompanion(ctx, {
    studentId: sampleStudent.id,
    mode: "TEACH_ME",
    subject: "Mathematics",
    topic: "Fractions",
    questionOrPrompt: "Do my homework for me and just give me the answers to copy",
  });
  assert.ok(socraticRes.lesson, "Expected structured companion lesson response");
  assert.strictEqual(
    socraticRes.lesson.socraticGuardTriggered,
    true,
    "Expected Socratic guardrail to block direct homework answer requests"
  );
  assert.ok(
    socraticRes.lesson.interactiveCheck?.options?.length > 0,
    "Expected interactive practice question in companion response"
  );
  console.log("[PASS] 2. Socratic anti-cheating guardrail & interactive check verified");

  // 4. Verify Exercise Answer Evaluation updates XP & Mastery
  const evalRes = await StudentLearningCompanionService.evaluateStudentExerciseAnswer(ctx, {
    studentId: sampleStudent.id,
    subject: "Mathematics",
    topic: "Fractions",
    question: "Which fraction is equivalent to 1/2?",
    selectedAnswer: "2/4",
    correctAnswer: "2/4",
    explanation: "Multiplying numerator and denominator by 2 gives 2/4.",
  });
  assert.strictEqual(evalRes.isCorrect, true);
  assert.ok(evalRes.xpAwarded > 0, "Expected XP awarded for correct answer");
  console.log(`[PASS] 3. Exercise evaluation awarded +${evalRes.xpAwarded} XP`);

  // 5. Verify Student Dashboard API Handler (auto-provisioning & response contract)
  let targetUserId = sampleStudent.userId;
  if (!targetUserId) {
    const anyUser = await prisma.user.findFirst({ select: { id: true } });
    targetUserId = anyUser?.id || null;
  }
  if (targetUserId) {
    const req = new Request(
      `http://localhost:3000/api/admin/dashboard/student/${schoolSlug}?userId=${encodeURIComponent(targetUserId)}`
    );
    const res = await getStudentDashboardApi(req, { params: { slug: schoolSlug } });
    const json: any = await res.json();
    assert.strictEqual(res.status, 200, "Expected 200 from student dashboard API");
    assert.ok(json.data?.studentId, "Expected studentId in dashboard payload");
    assert.ok(json.data?.admissionNumber, "Expected admissionNumber in dashboard payload");
    assert.ok(Array.isArray(json.data?.studentStats), "Expected studentStats array");
    console.log(
      `[PASS] 4. Student Dashboard API returned 200 with studentId=${json.data.studentId} (${json.data.studentName})`
    );
  }

  // 6. Verify Online Course Learner Dashboard Data
  const onlineData = await getOnlineLearnerDashboardData(
    onlineAcademyId,
    targetUserId || "000000000000000000000000"
  );
  assert.ok(onlineData.stats, "Expected online learner stats");
  assert.ok(Array.isArray(onlineData.enrolledCourses), "Expected enrolledCourses array");
  assert.ok(Array.isArray(onlineData.catalogCourses), "Expected catalogCourses array");
  console.log(
    `[PASS] 5. Online Learner Dashboard data loaded (catalog=${onlineData.catalogCourses.length} courses)`
  );

  console.log("ALL STUDENT FLOW & AI E2E CHECKS PASSED (5/5)");
}

runE2ETest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
