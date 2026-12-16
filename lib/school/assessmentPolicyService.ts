import prisma from "@/server/db/prismadb";
import { scoreToCbcRating } from "./cbcEngine";

export interface GradeBoundaryItem {
  label: string;
  descriptor: string;
  minScore: number;
  maxScore: number;
  gpaPoints?: number;
}

export interface EffectiveGradingPolicy {
  companyId: string;
  gradingModel: "CBC_4_LEVEL" | "PERCENTAGE_LETTER" | "GPA_4_SCALE" | "COMPETENCY_ONLY";
  caWeightPercent: number;
  examWeightPercent: number;
  passMarkPercent: number;
  gamificationEnabled: boolean;
  gradeBoundaries: GradeBoundaryItem[];
  promotionPolicy: {
    mode: "AUTO" | "MIN_PERFORMANCE" | "TEACHER_RECOMMENDATION";
    minAveragePercent: number;
  };
}

export const DEFAULT_CBC_BOUNDARIES: GradeBoundaryItem[] = [
  { label: "EE", descriptor: "Exceeding Expectation", minScore: 80, maxScore: 100 },
  { label: "ME", descriptor: "Meeting Expectation", minScore: 65, maxScore: 79.99 },
  { label: "AE", descriptor: "Approaching Expectation", minScore: 50, maxScore: 64.99 },
  { label: "BE", descriptor: "Below Expectation", minScore: 0, maxScore: 49.99 },
];

export const DEFAULT_LETTER_BOUNDARIES: GradeBoundaryItem[] = [
  { label: "A", descriptor: "Distinction", minScore: 80, maxScore: 100, gpaPoints: 4.0 },
  { label: "B", descriptor: "Merit", minScore: 70, maxScore: 79.99, gpaPoints: 3.3 },
  { label: "C", descriptor: "Credit", minScore: 60, maxScore: 69.99, gpaPoints: 2.7 },
  { label: "D", descriptor: "Pass", minScore: 50, maxScore: 59.99, gpaPoints: 2.0 },
  { label: "F", descriptor: "Fail", minScore: 0, maxScore: 49.99, gpaPoints: 0.0 },
];

export async function getEffectiveGradingPolicy(
  companyId: string
): Promise<EffectiveGradingPolicy> {
  const rec = await prisma.gradingPolicy
    .findUnique({ where: { companyId } })
    .catch(() => null);

  const model = (rec?.gradingModel || "CBC_4_LEVEL") as EffectiveGradingPolicy["gradingModel"];
  const defaultBoundaries =
    model === "CBC_4_LEVEL" || model === "COMPETENCY_ONLY"
      ? DEFAULT_CBC_BOUNDARIES
      : DEFAULT_LETTER_BOUNDARIES;

  return {
    companyId,
    gradingModel: model,
    caWeightPercent: rec?.caWeightPercent ?? 40,
    examWeightPercent: rec?.examWeightPercent ?? 60,
    passMarkPercent: rec?.passMarkPercent ?? 50,
    gamificationEnabled: rec?.gamificationEnabled ?? true,
    gradeBoundaries: Array.isArray(rec?.gradeBoundaries)
      ? (rec!.gradeBoundaries as any)
      : defaultBoundaries,
    promotionPolicy: (rec?.promotionPolicy as any) || {
      mode: "MIN_PERFORMANCE",
      minAveragePercent: 50,
    },
  };
}

export function resolveGradeLabel(
  scorePercent: number,
  policy: EffectiveGradingPolicy
): { label: string; descriptor: string; passed: boolean } {
  const match = policy.gradeBoundaries.find(
    (b) => scorePercent >= b.minScore && scorePercent <= b.maxScore
  );
  if (match) {
    return {
      label: match.label,
      descriptor: match.descriptor,
      passed: scorePercent >= policy.passMarkPercent,
    };
  }
  const cbc = scoreToCbcRating(scorePercent);
  return {
    label: cbc.code,
    descriptor: cbc.descriptor,
    passed: scorePercent >= policy.passMarkPercent,
  };
}

export interface GradeInputItem {
  score: number;
  maxScore?: number | null;
  assessmentStatus?: string | null;
  examId?: string | null;
  courseAssignmentId?: string | null;
}

/**
 * Computes weighted subject performance according to the school's configured
 * CA% + Exam% policy. Explicitly excludes ABSENT, EXEMPTED, INCOMPLETE, and NOT_ASSESSED
 * so missing marks are never silently treated as zero.
 */
export function computeWeightedSubjectAverage(
  items: GradeInputItem[],
  policy: Pick<EffectiveGradingPolicy, "caWeightPercent" | "examWeightPercent">
): {
  finalPercent: number | null;
  caAverage: number | null;
  examAverage: number | null;
  assessedCount: number;
  excludedCount: number;
} {
  const caScores: number[] = [];
  const examScores: number[] = [];
  let excludedCount = 0;

  for (const item of items) {
    const status = String(item.assessmentStatus || "ASSESSED").toUpperCase();
    if (status !== "ASSESSED") {
      excludedCount++;
      continue;
    }
    const max = item.maxScore && item.maxScore > 0 ? item.maxScore : 100;
    const pct = Math.max(0, Math.min(100, (Number(item.score || 0) / max) * 100));
    if (item.examId) {
      examScores.push(pct);
    } else {
      caScores.push(pct);
    }
  }

  const assessedCount = caScores.length + examScores.length;
  if (assessedCount === 0) {
    return {
      finalPercent: null,
      caAverage: null,
      examAverage: null,
      assessedCount: 0,
      excludedCount,
    };
  }

  const caAverage =
    caScores.length > 0
      ? Number((caScores.reduce((a, b) => a + b, 0) / caScores.length).toFixed(2))
      : null;
  const examAverage =
    examScores.length > 0
      ? Number((examScores.reduce((a, b) => a + b, 0) / examScores.length).toFixed(2))
      : null;

  let finalPercent: number;
  if (caAverage !== null && examAverage !== null) {
    const totalW = policy.caWeightPercent + policy.examWeightPercent || 100;
    finalPercent = Number(
      (
        (caAverage * policy.caWeightPercent + examAverage * policy.examWeightPercent) /
        totalW
      ).toFixed(2)
    );
  } else {
    finalPercent = (examAverage ?? caAverage)!;
  }

  return {
    finalPercent,
    caAverage,
    examAverage,
    assessedCount,
    excludedCount,
  };
}

/**
 * Auditable mark amendment helper: logs previous & new scores/status into GradeAmendment
 * and blocks unapproved edits on closed terms.
 */
export async function amendGradeWithAudit(params: {
  companyId: string;
  gradeId: string;
  newScore: number;
  newStatus?: "ASSESSED" | "ABSENT" | "EXEMPTED" | "INCOMPLETE" | "NOT_ASSESSED";
  reason: string;
  amendedById: string;
}) {
  const existing = await prisma.grade.findFirst({
    where: { id: params.gradeId, companyId: params.companyId },
    include: { term: { select: { id: true, lifecycleStatus: true } } },
  });

  if (!existing) {
    throw new Error("Grade record not found in this school.");
  }

  if (existing.term?.lifecycleStatus === "CLOSED") {
    throw new Error("Cannot amend marks in a CLOSED term. Authorized reopening is required first.");
  }

  const policy = await getEffectiveGradingPolicy(params.companyId);
  const max = existing.maxScore && existing.maxScore > 0 ? existing.maxScore : 100;
  const pct = (params.newScore / max) * 100;
  const resolved = resolveGradeLabel(pct, policy);
  const nextStatus = params.newStatus || existing.assessmentStatus || "ASSESSED";

  const [updatedGrade, amendment] = await Promise.all([
    prisma.grade.update({
      where: { id: existing.id },
      data: {
        score: params.newScore,
        assessmentStatus: nextStatus as any,
        gradeValue: nextStatus === "ASSESSED" ? resolved.label : nextStatus,
        gradeStatus:
          nextStatus === "ASSESSED"
            ? resolved.passed
              ? "PASSED"
              : "FAILED"
            : "PENDING",
      },
    }),
    prisma.gradeAmendment.create({
      data: {
        companyId: params.companyId,
        gradeId: existing.id,
        studentId: existing.studentId,
        previousScore: existing.score,
        newScore: params.newScore,
        previousStatus: existing.assessmentStatus,
        newStatus: nextStatus,
        reason: params.reason,
        amendedById: params.amendedById,
      },
    }),
  ]);

  return { updatedGrade, amendment };
}
