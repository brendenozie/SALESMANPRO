import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { courseAccess, LMS_MANAGE, LMS_MODELS, LMS_VIEW, LmsError, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { notifyLearners } from "@/lib/lms/notifications";
import { issueCertificate, recountProgress } from "@/lib/lms/progress";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const schema = z.object({ companyId: z.string(), id: z.string(), grade: z.coerce.number().min(0), feedback: z.string().max(5000).optional().nullable() });

/** Work handed in for one assessment. */
export const GET = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const assignmentId = new URL(request.url).searchParams.get("assignmentId");
    await assertEducationModel(context.companyId, [...LMS_MODELS], "Marking");
    const assignment = isValidObjectId(assignmentId)
      ? await prisma.courseAssignment.findFirst({ where: { id: assignmentId!, course: { is: { companyId: context.companyId } } }, select: { id: true, courseId: true, courseAssignmentQuestions: { orderBy: { order: "asc" }, select: { id: true, questionText: true, correctAnswer: true } } } })
      : null;
    if (!assignment) throw new LmsError("Assessment not found", 404);
    await staffCourse(context.authContext, context.companyId, assignment.courseId);
    const rows = await prisma.assignmentSubmission.findMany({
      where: { assignmentId: assignment.id }, orderBy: { submittedAt: "desc" }, take: 500,
      include: { student: { select: { firstName: true, lastName: true, contactEmail: true, user: { select: { name: true, email: true } } } } },
    });
    return formatResponse(true, rows.map((r) => {
      let answers: Record<string, unknown> = {};
      if (assignment.courseAssignmentQuestions.length) try { answers = JSON.parse(r.submissionContent || "{}"); } catch { /* written before questions existed */ }
      return {
        id: r.id, grade: r.grade, feedback: r.comments || "", submittedAt: r.submittedAt.toISOString(), link: r.submissionUrl || "",
        learner: r.student.user?.name || `${r.student.firstName} ${r.student.lastName}`.trim(), email: r.student.user?.email || r.student.contactEmail || "",
        text: assignment.courseAssignmentQuestions.length ? "" : r.submissionContent || "",
        answers: assignment.courseAssignmentQuestions.map((q) => ({ question: q.questionText, answer: String(answers[q.id] ?? ""), expected: q.correctAnswer || "" })),
      };
    }), null, 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_VIEW },
);

/** Marks one piece of work and tells the learner. */
export const PATCH = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, schema);
    if (!parsed.success) return parsed.response;
    const { id, grade, feedback } = parsed.data;
    await assertEducationModel(context.companyId, [...LMS_MODELS], "Marking");
    const row = isValidObjectId(id)
      ? await prisma.assignmentSubmission.findFirst({ where: { id, course: { is: { companyId: context.companyId } } }, include: { assignment: { select: { title: true, maxGrade: true } }, student: { select: { id: true, userId: true } } } })
      : null;
    if (!row) throw new LmsError("Submission not found", 404);
    const course = await staffCourse(context.authContext, context.companyId, row.courseId);
    const max = row.assignment.maxGrade || 100;
    if (grade > max) throw new LmsError(`The highest mark is ${max}.`, 400);
    const marker = await prisma.educator.findFirst({ where: { userId: context.user.id }, select: { id: true } });
    const saved = await prisma.assignmentSubmission.update({ where: { id: row.id }, data: { grade, comments: feedback?.trim() || null, gradedAt: new Date(), reviewedAt: new Date(), reviewedById: marker?.id } });
    if (row.student.userId) {
      await notifyLearners({ companyId: context.companyId, courseId: course.id, userIds: [row.student.userId], key: `lms-marked:${row.id}:${saved.gradedAt!.getTime()}`, title: `Marked: ${row.assignment.title}`, message: `You got ${grade} out of ${max}.${feedback?.trim() ? ` ${feedback.trim()}` : ""}` });
      // A pass here can be the last thing the learner needed.
      const access = await courseAccess({ id: row.student.userId }, course.id).catch(() => null);
      if (access?.enrollment) {
        const tally = await recountProgress(access, row.student.userId);
        if (tally.finished && tally.enrollment) await issueCertificate({ companyId: context.companyId, courseId: course.id, userId: row.student.userId, studentId: row.student.id, enrollmentId: tally.enrollment.id }).catch(() => null);
      }
    }
    return formatResponse(true, { id: saved.id, grade: saved.grade, feedback: saved.comments || "" }, "Mark saved", 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);
