import prisma from "@/server/db/prismadb";
import { getEffectiveGradingPolicy } from "./assessmentPolicyService";

export interface ProgressionCandidate {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  currentLevelId: string | null;
  currentLevelName: string;
  currentClassroomId: string | null;
  finalAverage: number | null;
  recommendedDecision: "PROMOTED" | "CONDITIONAL" | "REPEATED" | "GRADUATED";
  recommendedNextLevelId: string | null;
  recommendedNextLevelName: string | null;
}

export async function previewYearProgression(params: {
  companyId: string;
  fromAcademicYearId?: string;
}): Promise<{
  candidates: ProgressionCandidate[];
  levels: Array<{ id: string; name: string; sortOrder: number }>;
}> {
  const [policy, levels, students] = await Promise.all([
    getEffectiveGradingPolicy(params.companyId),
    prisma.academicLevel.findMany({
      where: { companyId: params.companyId },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, sortOrder: true },
    }),
    prisma.student.findMany({
      where: { companyId: params.companyId },
      include: {
        StudentAcademicLevel: {
          orderBy: { assignedAt: "desc" },
          take: 1,
          include: { academicLevel: { select: { id: true, name: true, sortOrder: true } } },
        },
        grades: {
          where: params.fromAcademicYearId
            ? { academicYearId: params.fromAcademicYearId, assessmentStatus: "ASSESSED" }
            : { assessmentStatus: "ASSESSED" },
          select: { score: true, maxScore: true },
        },
      },
      orderBy: { firstName: "asc" },
    }),
  ]);

  const minPass = policy.promotionPolicy?.minAveragePercent ?? policy.passMarkPercent ?? 50;

  const candidates: ProgressionCandidate[] = students.map((st) => {
    const placement = st.StudentAcademicLevel?.[0];
    const currentLevelId = placement?.academicLevelId || null;
    const currentLevelName =
      placement?.academicLevel?.name || st.currentClass || "Unassigned";

    const scores = st.grades.map((g) => {
      const max = g.maxScore && g.maxScore > 0 ? g.maxScore : 100;
      return (g.score / max) * 100;
    });
    const finalAverage =
      scores.length > 0
        ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2))
        : null;

    const currentIdx = levels.findIndex((l) => l.id === currentLevelId);
    const nextLevel = currentIdx >= 0 && currentIdx + 1 < levels.length ? levels[currentIdx + 1] : null;
    const isTopLevel = currentIdx >= 0 && currentIdx === levels.length - 1;

    let recommendedDecision: ProgressionCandidate["recommendedDecision"] = "PROMOTED";
    if (policy.promotionPolicy?.mode === "AUTO") {
      recommendedDecision = isTopLevel ? "GRADUATED" : "PROMOTED";
    } else if (finalAverage !== null && finalAverage < minPass) {
      recommendedDecision = "REPEATED";
    } else if (isTopLevel) {
      recommendedDecision = "GRADUATED";
    }

    return {
      studentId: st.id,
      studentName: `${st.firstName} ${st.lastName}`.trim(),
      admissionNumber: st.admissionNumber,
      currentLevelId,
      currentLevelName,
      currentClassroomId: placement?.classRoomId || null,
      finalAverage,
      recommendedDecision,
      recommendedNextLevelId:
        recommendedDecision === "REPEATED"
          ? currentLevelId
          : nextLevel?.id || null,
      recommendedNextLevelName:
        recommendedDecision === "REPEATED"
          ? currentLevelName
          : nextLevel?.name || (recommendedDecision === "GRADUATED" ? "Graduated" : null),
    };
  });

  return { candidates, levels };
}

/**
 * Executes an auditable bulk class transition, recording PromotionDecision
 * rows and updating StudentAcademicLevel / Student.currentClass without
 * deleting any historical Grade, ExamSubmission, or ReportCardSnapshot records.
 */
export async function executeBulkPromotion(params: {
  companyId: string;
  approvedById: string;
  fromAcademicYearId?: string;
  toAcademicYearId?: string;
  decisions: Array<{
    studentId: string;
    fromAcademicLevelId?: string | null;
    toAcademicLevelId?: string | null;
    toClassroomId?: string | null;
    decision: "PROMOTED" | "CONDITIONAL" | "REPEATED" | "GRADUATED" | "TRANSFERRED";
    finalAverage?: number | null;
    notes?: string;
  }>;
}) {
  let processed = 0;

  for (const item of params.decisions) {
    await prisma.promotionDecision.create({
      data: {
        companyId: params.companyId,
        studentId: item.studentId,
        fromAcademicYearId: params.fromAcademicYearId || undefined,
        toAcademicYearId: params.toAcademicYearId || undefined,
        fromAcademicLevelId: item.fromAcademicLevelId || undefined,
        toAcademicLevelId: item.toAcademicLevelId || undefined,
        toClassroomId: item.toClassroomId || undefined,
        decision: item.decision,
        finalAverage: item.finalAverage ?? undefined,
        notes: item.notes,
        approvedById: params.approvedById,
      },
    });

    if (
      (item.decision === "PROMOTED" || item.decision === "CONDITIONAL" || item.decision === "REPEATED") &&
      item.toAcademicLevelId
    ) {
      const targetLevel = await prisma.academicLevel.findFirst({
        where: { id: item.toAcademicLevelId, companyId: params.companyId },
        select: { id: true, name: true },
      });

      if (targetLevel) {
        const existingPlacement = await prisma.studentAcademicLevel.findFirst({
          where: { studentId: item.studentId, academicLevelId: targetLevel.id },
        });

        if (existingPlacement) {
          await prisma.studentAcademicLevel.update({
            where: { id: existingPlacement.id },
            data: {
              academicYearId: params.toAcademicYearId || existingPlacement.academicYearId,
              classRoomId: item.toClassroomId ?? existingPlacement.classRoomId,
              isRepeat: item.decision === "REPEATED",
              repeatReason: item.decision === "REPEATED" ? item.notes || "Academic review" : null,
            },
          });
        } else {
          await prisma.studentAcademicLevel.create({
            data: {
              studentId: item.studentId,
              academicLevelId: targetLevel.id,
              academicYearId: params.toAcademicYearId || undefined,
              classRoomId: item.toClassroomId || undefined,
              isRepeat: item.decision === "REPEATED",
              repeatReason: item.decision === "REPEATED" ? item.notes : undefined,
            },
          });
        }

        await prisma.student.update({
          where: { id: item.studentId },
          data: { currentClass: targetLevel.name },
        });
      }
    } else if (item.decision === "GRADUATED") {
      await prisma.student.update({
        where: { id: item.studentId },
        data: { currentClass: "Graduated" },
      });
    }

    processed++;
  }

  return { processed };
}
