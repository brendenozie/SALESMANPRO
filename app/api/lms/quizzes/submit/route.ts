import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { recordActivityOutcome } from "@/lib/learning-engine/engagementAndMasteryService";
import { LMS_MODELS, LmsError, requireCourseAccess } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { notifyAcademy } from "@/lib/lms/notifications";
import { enrolmentFor, issueCertificate, recountProgress } from "@/lib/lms/progress";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({
  courseId: z.string(),
  assignmentId: z.string(),
  answers: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  text: z.string().max(20_000).optional(),
  link: z.string().max(1000).optional(),
}).passthrough();

const clean = (value: unknown) => String(value ?? "").trim().toLowerCase();

/** Hands in a quiz or an assignment. Quizzes with set answers are marked here; everything else waits for an instructor. */
export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, payloadSchema);
    if (!parsed.success) return parsed.response;
    const { courseId, assignmentId, answers = {}, text = "", link = "" } = parsed.data;
    const user = context.user;
    const access = await requireCourseAccess(user, courseId);
    const { companyId } = access.course;
    await assertEducationModel(companyId, [...LMS_MODELS], "LMS quiz submission");

    const assignment = isValidObjectId(assignmentId)
      ? await prisma.courseAssignment.findFirst({ where: { id: assignmentId, courseId, status: "Published" }, include: { courseAssignmentQuestions: { orderBy: { order: "asc" } } } })
      : null;
    if (!assignment) throw new LmsError("Quiz/assignment not found for this course", 404);
    const questions = assignment.courseAssignmentQuestions;
    if (link && !/^https?:\/\/\S+$/i.test(link.trim())) throw new LmsError("The link must start with http:// or https://", 400);
    if (questions.length === 0 && !text.trim() && !link.trim()) throw new LmsError("Write your answer or add a link to your work.", 400);
    if (questions.length > 0 && questions.every((q) => !clean(answers[q.id]))) throw new LmsError("Answer at least one question.", 400);

    const enrollment = await enrolmentFor(access, user.id);
    if (!enrollment) throw new LmsError("You are previewing this course. Only enrolled learners hand in work.", 403);

    const student =
      (await prisma.student.findFirst({ where: { userId: user.id, companyId }, select: { id: true } })) ||
      (await (async () => {
        const person = await prisma.user.findUnique({ where: { id: user.id }, select: { name: true, email: true } });
        const [firstName = "Online", ...rest] = (person?.name || "Online Learner").trim().split(/\s+/);
        return prisma.student.create({
          data: {
            userId: user.id, companyId, firstName, lastName: rest.join(" ") || "Learner", contactEmail: person?.email || null,
            admissionNumber: `LMS-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
            loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
          },
          select: { id: true },
        });
      })());

    const byHand = questions.length === 0 || questions.some((q) => !clean(q.correctAnswer));
    let totalPoints = 0;
    let earnedPoints = 0;
    const breakdown = questions.map((q) => {
      const points = q.points ?? 1;
      totalPoints += points;
      const correct = Boolean(clean(q.correctAnswer)) && clean(answers[q.id]) === clean(q.correctAnswer);
      if (correct) earnedPoints += points;
      return { questionId: q.id, correct };
    });
    const maxGrade = assignment.maxGrade || totalPoints || 100;
    const scorePercent = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
    const passed = !byHand && scorePercent >= 50;
    const key = { assignmentId_studentId: { assignmentId: assignment.id, studentId: student.id } };
    const earlier = await prisma.assignmentSubmission.findUnique({ where: key, select: { grade: true } });
    const numericGrade = Math.round((scorePercent / 100) * maxGrade * 10) / 10;
    // A worse second try keeps the better mark.
    const grade = byHand ? null : Math.max(numericGrade, earlier?.grade ?? 0);
    const data = {
      grade,
      gradedAt: byHand ? null : new Date(),
      submittedAt: new Date(),
      submissionContent: questions.length ? JSON.stringify(answers) : text.trim(),
      submissionUrl: link.trim() || null,
      comments: byHand ? null : `Auto-graded LMS quiz: ${scorePercent}% (${passed ? "Passed" : "Needs Review"})`,
      reviewedAt: null,
    };
    const submission = await prisma.assignmentSubmission.upsert({ where: key, update: data, create: { assignmentId: assignment.id, studentId: student.id, courseId, companyId, ...data } });

    if (byHand) {
      await notifyAcademy({ companyId, courseId, page: "course-assignments", key: `lms-handed-in:${submission.id}:${submission.submittedAt.getTime()}`, title: "Work to mark", message: `${user.name || "A learner"} handed in "${assignment.title}" (${access.course.title}).` });
      return formatResponse(true, { submissionId: submission.id, awaitingMarking: true, scorePercent: null, passed: false, maxGrade, breakdown: [] }, "Handed in. Your instructor will mark it.", 200);
    }

    await recordActivityOutcome({
      companyId, userId: user.id, contextType: "ONLINE_COURSE",
      activity: { id: `lms-quiz-${assignment.id}`, title: assignment.title, topic: assignment.title, type: "MULTIPLE_CHOICE", points: 20, payload: { question: assignment.title, options: ["Pass", "Retry"], correctIndex: 0 } },
      response: { selectedIndex: passed ? 0 : 1 },
    }).catch(() => {});

    // Passing the last quiz can finish the course.
    const tally = await recountProgress(access, user.id);
    const certificate = tally.finished && tally.enrollment
      ? await issueCertificate({ companyId, courseId, userId: user.id, studentId: student.id, enrollmentId: tally.enrollment.id }).then((r) => r.certificate, () => null)
      : null;
    return formatResponse(true, { submissionId: submission.id, scorePercent, numericGrade, maxGrade, passed, breakdown, certificate }, passed ? "Quiz passed!" : "Quiz submitted. Review the lesson and try again.", 200);
  }),
);
