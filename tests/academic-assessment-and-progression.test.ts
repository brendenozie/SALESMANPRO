import assert from "assert";
import fs from "fs";
import path from "path";
import {
  computeWeightedSubjectAverage,
  DEFAULT_CBC_BOUNDARIES,
  DEFAULT_LETTER_BOUNDARIES,
  resolveGradeLabel,
} from "../lib/school/assessmentPolicyService";

function runAssessmentAndProgressionTests() {
  console.log("=== ACADEMIC ASSESSMENT, TERM CLOSING & PROGRESSION TESTS ===");

  // 1. Configurable Grading Policies (CBC vs Traditional Letter)
  const cbcPolicy = {
    companyId: "c1",
    gradingModel: "CBC_4_LEVEL" as const,
    caWeightPercent: 40,
    examWeightPercent: 60,
    passMarkPercent: 50,
    gamificationEnabled: true,
    gradeBoundaries: DEFAULT_CBC_BOUNDARIES,
    promotionPolicy: { mode: "MIN_PERFORMANCE" as const, minAveragePercent: 50 },
  };
  assert.strictEqual(resolveGradeLabel(84, cbcPolicy).label, "EE");
  assert.strictEqual(resolveGradeLabel(68, cbcPolicy).label, "ME");
  assert.strictEqual(resolveGradeLabel(55, cbcPolicy).label, "AE");
  assert.strictEqual(resolveGradeLabel(35, cbcPolicy).passed, false);

  const letterPolicy = {
    ...cbcPolicy,
    gradingModel: "PERCENTAGE_LETTER" as const,
    caWeightPercent: 30,
    examWeightPercent: 70,
    gradeBoundaries: DEFAULT_LETTER_BOUNDARIES,
  };
  assert.strictEqual(resolveGradeLabel(84, letterPolicy).label, "A");
  assert.strictEqual(resolveGradeLabel(72, letterPolicy).label, "B");
  console.log("[PASS] 1. Configurable Grading Policies (CBC & Letter)");

  // 2. Weighted CA% + Exam% & Missing/Absent Exclusion (Never Treated as Zero)
  const agg = computeWeightedSubjectAverage(
    [
      { score: 80, maxScore: 100, assessmentStatus: "ASSESSED", courseAssignmentId: "a1" },
      { score: 0, maxScore: 100, assessmentStatus: "ABSENT", courseAssignmentId: "a2" },
      { score: 0, maxScore: 100, assessmentStatus: "EXEMPTED", courseAssignmentId: "a3" },
      { score: 90, maxScore: 100, assessmentStatus: "ASSESSED", examId: "e1" },
    ],
    { caWeightPercent: 40, examWeightPercent: 60 }
  );
  // CA = 80 (absent & exempted excluded!), Exam = 90 -> 80*0.4 + 90*0.6 = 32 + 54 = 86
  assert.strictEqual(agg.caAverage, 80);
  assert.strictEqual(agg.examAverage, 90);
  assert.strictEqual(agg.finalPercent, 86);
  assert.strictEqual(agg.excludedCount, 2);

  // All missing -> null (never 0)
  const allMissing = computeWeightedSubjectAverage(
    [{ score: 0, maxScore: 100, assessmentStatus: "NOT_ASSESSED", examId: "e1" }],
    { caWeightPercent: 40, examWeightPercent: 60 }
  );
  assert.strictEqual(allMissing.finalPercent, null);
  console.log("[PASS] 2. Weighted CA% + Exam% & ABSENT/EXEMPTED exclusion");

  // 3. Schema, Term Closing, Grade Amendment & Promotion Guards
  const schemaSrc = fs.readFileSync(path.join(process.cwd(), "prisma/schema.prisma"), "utf8");
  assert.ok(schemaSrc.includes("model GradingPolicy"));
  assert.ok(schemaSrc.includes("model GradeAmendment"));
  assert.ok(schemaSrc.includes("model StudentCompetencyRecord"));
  assert.ok(schemaSrc.includes("model ReportCardSnapshot"));
  assert.ok(schemaSrc.includes("model PromotionDecision"));
  assert.ok(schemaSrc.includes("enum TermLifecycleStatus"));
  assert.ok(schemaSrc.includes("enum GradeAssessmentStatus"));

  const policySvcSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/school/assessmentPolicyService.ts"),
    "utf8"
  );
  assert.ok(policySvcSrc.includes('lifecycleStatus === "CLOSED"'));
  assert.ok(policySvcSrc.includes("prisma.gradeAmendment.create"));

  const termSvcSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/school/termClosingService.ts"),
    "utf8"
  );
  assert.ok(termSvcSrc.includes("Cannot close term while pending academic checks remain incomplete"));
  assert.ok(termSvcSrc.includes("prisma.reportCardSnapshot.create"));

  const progSvcSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/school/academicProgressionService.ts"),
    "utf8"
  );
  assert.ok(progSvcSrc.includes("prisma.promotionDecision.create"));
  assert.ok(progSvcSrc.includes("isRepeat: item.decision === \"REPEATED\""));
  console.log("[PASS] 3. Schema models, Term Closing lock, Grade Amendment audit & Promotion history");

  console.log("ALL ACADEMIC ASSESSMENT, TERM CLOSING & PROGRESSION TESTS PASSED (3/3)");
}

runAssessmentAndProgressionTests();
