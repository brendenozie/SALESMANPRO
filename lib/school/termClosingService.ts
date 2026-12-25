import prisma from "@/server/db/prismadb";
import {
  computeWeightedSubjectAverage,
  getEffectiveGradingPolicy,
  resolveGradeLabel,
} from "./assessmentPolicyService";
import { isUnset } from "@/lib/isUnset";
import { announceResults } from "./communication";

export interface TermReadinessSummary {
  termId: string;
  termName: string;
  lifecycleStatus: string;
  isReadyToClose: boolean;
  checks: Array<{
    key: string;
    label: string;
    status: "COMPLETE" | "PENDING";
    detail: string;
  }>;
  stats: {
    studentsCount: number;
    examsCount: number;
    unpublishedExamsCount: number;
    unmarkedExamSubmissionsCount: number;
    unmarkedAssignmentSubmissionsCount: number;
    incompleteGradesCount: number;
    snapshotsGeneratedCount: number;
  };
}

export async function getTermReadinessSummary(
  companyId: string,
  termId: string
): Promise<TermReadinessSummary> {
  const term = await prisma.term.findFirst({
    where: { id: termId, companyId },
  });
  if (!term) {
    throw new Error("Academic term not found in this school.");
  }

  const [
    studentsCount,
    exams,
    unmarkedExamSubmissionsCount,
    unmarkedAssignmentSubmissionsCount,
    incompleteGradesCount,
    snapshotsGeneratedCount,
  ] = await Promise.all([
    prisma.student.count({ where: { companyId } }),
    prisma.exam.findMany({
      where: { companyId, termId },
      select: { id: true, isPublished: true },
    }),
    prisma.examSubmission.count({
      where: { exam: { companyId, termId }, AND: isUnset("score") },
    }),
    prisma.assignmentSubmission.count({
      where: { assignment: { companyId, termId }, AND: isUnset("grade") },
    }),
    prisma.grade.count({
      where: { companyId, termId, assessmentStatus: "INCOMPLETE" },
    }),
    prisma.reportCardSnapshot.count({
      where: { companyId, termId },
    }),
  ]);

  const unpublishedExamsCount = exams.filter((e) => !e.isPublished).length;

  const checks: TermReadinessSummary["checks"] = [
    {
      key: "exams_published",
      label: "Examinations Published & Moderated",
      status: unpublishedExamsCount === 0 ? "COMPLETE" : "PENDING",
      detail:
        unpublishedExamsCount === 0
          ? `All ${exams.length} term exam(s) published`
          : `${unpublishedExamsCount} exam(s) still in draft/unpublished`,
    },
    {
      key: "exam_marking",
      label: "Exam Marking Completed",
      status: unmarkedExamSubmissionsCount === 0 ? "COMPLETE" : "PENDING",
      detail:
        unmarkedExamSubmissionsCount === 0
          ? "Zero unmarked exam submissions"
          : `${unmarkedExamSubmissionsCount} exam submission(s) awaiting marks`,
    },
    {
      key: "assignment_marking",
      label: "Continuous Assessment / Assignment Marking",
      status: unmarkedAssignmentSubmissionsCount === 0 ? "COMPLETE" : "PENDING",
      detail:
        unmarkedAssignmentSubmissionsCount === 0
          ? "All submitted assignments graded"
          : `${unmarkedAssignmentSubmissionsCount} assignment submission(s) awaiting grading`,
    },
    {
      key: "missing_marks",
      label: "Missing / Incomplete Marks Resolved",
      status: incompleteGradesCount === 0 ? "COMPLETE" : "PENDING",
      detail:
        incompleteGradesCount === 0
          ? "No incomplete grade records"
          : `${incompleteGradesCount} grade(s) marked INCOMPLETE`,
    },
  ];

  const isReadyToClose = checks.every((c) => c.status === "COMPLETE");

  return {
    termId: term.id,
    termName: term.name,
    lifecycleStatus: term.lifecycleStatus,
    isReadyToClose,
    checks,
    stats: {
      studentsCount,
      examsCount: exams.length,
      unpublishedExamsCount,
      unmarkedExamSubmissionsCount,
      unmarkedAssignmentSubmissionsCount,
      incompleteGradesCount,
      snapshotsGeneratedCount,
    },
  };
}

/**
 * Generates immutable ReportCardSnapshot records for all students in the term
 * and transitions the term to PUBLISHED or CLOSED.
 */
export async function closeOrPublishTerm(params: {
  companyId: string;
  termId: string;
  actorUserId: string;
  targetStatus: "PUBLISHED" | "CLOSED";
  forceClose?: boolean;
}) {
  const readiness = await getTermReadinessSummary(params.companyId, params.termId);
  if (params.targetStatus === "CLOSED" && !readiness.isReadyToClose && !params.forceClose) {
    throw new Error(
      "Cannot close term while pending academic checks remain incomplete. Resolve pending items or pass forceClose=true with authorization."
    );
  }

  const term = await prisma.term.findFirst({
    where: { id: params.termId, companyId: params.companyId },
  });
  if (!term) throw new Error("Term not found.");

  const policy = await getEffectiveGradingPolicy(params.companyId);
  if (term.lifecycleStatus === "CLOSED") throw new Error("This term is already closed. Reopen it before publishing again.");
  const students = await prisma.student.findMany({
    where: { companyId: params.companyId },
    include: {
      StudentAcademicLevel: {
        orderBy: { assignedAt: "desc" },
        take: 1,
      },
      Grade: {
        where: { termId: params.termId },
        include: { course: { select: { id: true, title: true } } },
      },
    },
  });

  let snapshotsCreated = 0;
  const reported: string[] = [];
  for (const st of students) {
    const byCourse = new Map<string, { courseTitle: string; items: any[] }>();
    for (const g of st.Grade) {
      const cid = g.courseId;
      const entry = byCourse.get(cid) || {
        courseTitle: g.course?.title || "Subject",
        items: [],
      };
      entry.items.push(g);
      byCourse.set(cid, entry);
    }

    const subjectResults: any[] = [];
    for (const [cid, entry] of byCourse.entries()) {
      const agg = computeWeightedSubjectAverage(entry.items, policy);
      if (agg.finalPercent === null) continue;
      const resolved = resolveGradeLabel(agg.finalPercent, policy);
      subjectResults.push({
        courseId: cid,
        subject: entry.courseTitle,
        caAverage: agg.caAverage,
        examAverage: agg.examAverage,
        finalPercent: agg.finalPercent,
        grade: resolved.label,
        descriptor: resolved.descriptor,
      });
    }

    // A pupil nobody has marked has no report to publish.
    if (!subjectResults.length) continue;

    const overallAverage =
      subjectResults.length > 0
        ? Number(
            (
              subjectResults.reduce((s, r) => s + r.finalPercent, 0) /
              subjectResults.length
            ).toFixed(2)
          )
        : 0;
    const overallResolved = resolveGradeLabel(overallAverage, policy);

    const register = await prisma.attendanceRecord.findMany({
      where: { studentId: st.id, date: { gte: term.startDate, lte: new Date(term.endDate.getTime() + 24 * 60 * 60 * 1000 - 1) } },
      select: { status: true },
    });
    const attended = register.filter((r) => r.status === "PRESENT" || r.status === "TARDY").length;
    const snapshot = {
        companyId: params.companyId,
        studentId: st.id,
        academicYearId: term.academicYearId,
        termId: term.id,
        academicLevelId: st.StudentAcademicLevel?.[0]?.academicLevelId || undefined,
        gradingModel: policy.gradingModel,
        overallAverage,
        overallGrade: overallResolved.label,
        subjectResults: subjectResults as any,
        isPublished: true,
        approvedById: params.actorUserId,
        publishedAt: new Date(),
        ...(register.length ? { attendanceRate: Math.round((attended / register.length) * 100) } : {}),
    };
    // Publishing again, or closing a published term, brings the pupil's report up to date instead of adding a second one.
    const earlier = await prisma.reportCardSnapshot.findFirst({ where: { companyId: params.companyId, studentId: st.id, termId: term.id }, select: { id: true } });
    if (earlier) await prisma.reportCardSnapshot.update({ where: { id: earlier.id }, data: snapshot });
    else await prisma.reportCardSnapshot.create({ data: snapshot });
    reported.push(st.id);
    snapshotsCreated++;
  }

  await prisma.grade.updateMany({
    where: { companyId: params.companyId, termId: term.id },
    data: { isPublished: true },
  });
  // Sent once per term, however often it is published.
  await announceResults(params.companyId, {
    studentIds: reported,
    title: `${term.name} results are ready`,
    message: "The school has published this term's results and report cards.",
    key: `term-results:${term.id}`,
  });

  const updatedTerm = await prisma.term.update({
    where: { id: term.id },
    data: {
      lifecycleStatus: params.targetStatus,
      ...(params.targetStatus === "CLOSED"
        ? { closedAt: new Date(), closedById: params.actorUserId, isActive: false }
        : {}),
    },
  });

  return { term: updatedTerm, snapshotsCreated };
}

export async function reopenClosedTerm(params: {
  companyId: string;
  termId: string;
  reason: string;
}) {
  const term = await prisma.term.findFirst({
    where: { id: params.termId, companyId: params.companyId },
  });
  if (!term) throw new Error("Term not found.");

  return prisma.term.update({
    where: { id: term.id },
    data: {
      lifecycleStatus: "IN_REVIEW",
      isActive: true,
      reopenReason: params.reason,
    },
  });
}
