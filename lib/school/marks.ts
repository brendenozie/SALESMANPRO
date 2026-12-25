/**
 * lib/school/marks.ts: saving one mark in the mark book. The gradebook, exam marking and homework marking all use it, so a
 * mark given anywhere reaches the report card with what it was out of and the term it counts in.
 */
import type { Grade } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { resolveGradeLabel, type EffectiveGradingPolicy } from "@/lib/school/assessmentPolicyService";

export interface MarkInput {
  companyId: string;
  studentId: string;
  courseId: string;
  examId?: string | null;
  courseAssignmentId?: string | null;
  termId?: string | null;
  academicYearId?: string | null;
  score: number;
  maxScore: number;
  comments?: string | null;
  educatorId?: string | null;
  actorUserId: string;
  policy: EffectiveGradingPolicy;
}

export async function saveMark(input: MarkInput): Promise<Grade> {
  const { companyId, studentId, courseId, examId = null, courseAssignmentId = null, termId = null, academicYearId = null, score, maxScore } = input;
  const label = resolveGradeLabel((score / maxScore) * 100, input.policy);
  // Only the mark for this same assessment is replaced. A mark without one stands apart from every exam and homework.
  const existing = await prisma.grade.findFirst({
    where: {
      companyId,
      courseId,
      studentId,
      ...(examId
        ? { examId }
        : courseAssignmentId
          ? { courseAssignmentId }
          : { AND: [isUnset("examId"), isUnset("courseAssignmentId"), ...(termId ? [{ termId }] : [])] as any[] }),
    },
  });
  const data = {
    score,
    maxScore,
    assessmentStatus: "ASSESSED" as const,
    gradeValue: label.label,
    gradeStatus: label.passed ? ("PASSED" as const) : ("FAILED" as const),
    comments: input.comments ?? existing?.comments ?? null,
    ...(input.educatorId ? { recordedById: input.educatorId } : {}),
  };
  if (existing?.isPublished && existing.score !== score) {
    // Families have already seen this mark, so the change is kept on record.
    await prisma.gradeAmendment.create({
      data: { companyId, gradeId: existing.id, studentId, previousScore: existing.score, newScore: score, previousStatus: existing.assessmentStatus, newStatus: "ASSESSED", reason: "Corrected in the mark book", amendedById: input.actorUserId },
    });
  }
  return existing
    ? prisma.grade.update({ where: { id: existing.id }, data: { ...data, ...(existing.termId || !termId ? {} : { termId, academicYearId }) } })
    : prisma.grade.create({ data: { ...data, studentId, courseId, companyId, examId, courseAssignmentId, termId, academicYearId } });
}

/** The school's current term, for marks whose assessment names none. */
export async function currentTerm(companyId: string, termId?: string | null) {
  return prisma.term.findFirst({
    where: { companyId, ...(termId ? { id: termId } : { isActive: true }) },
    orderBy: { startDate: "desc" },
    select: { id: true, academicYearId: true, lifecycleStatus: true },
  });
}
