import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import { recordActivityOutcome } from "@/lib/learning-engine/engagementAndMasteryService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  if (!auth.success || !auth.user?.id) return formatResponse(false, null, "Authentication required", 401);
  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const requestedCompanyId = context.companyId || context.user?.companyId || body.companyId;
  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;
  const { courseId, assignmentId, answers } = body;

  if (!courseId || !assignmentId || !answers || typeof answers !== "object") {
    return formatResponse(
      false,
      null,
      "companyId, courseId, assignmentId, and answers are required",
      400
    );
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "LMS quiz submission"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const assignment = await prisma.courseAssignment.findFirst({
    where: { id: assignmentId, courseId, course: { companyId } },
    include: {
      courseAssignmentQuestions: { orderBy: { order: "asc" } },
    },
  });

  if (!assignment) {
    return formatResponse(false, null, "Quiz/assignment not found for this course", 404);
  }

  let student = await prisma.student.findFirst({
    where: { userId: auth.user.id, companyId },
    select: { id: true },
  });

  if (!student) {
    const nameParts = (auth.user.name || "Online Learner").trim().split(/\s+/);
    const firstName = nameParts[0] || "Online";
    const lastName = nameParts.slice(1).join(" ") || "Learner";
    student = await prisma.student.create({
      data: {
        userId: auth.user.id,
        companyId,
        firstName,
        lastName,
        contactEmail: auth.user.email || null,
        admissionNumber: `LMS-${Date.now().toString(36).toUpperCase()}`,
        loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
      },
      select: { id: true },
    });
  }

  let totalPoints = 0;
  let earnedPoints = 0;
  const breakdown: Array<{ questionId: string; correct: boolean; expected?: string }> = [];

  for (const q of assignment.courseAssignmentQuestions) {
    const pts = q.points ?? 1;
    totalPoints += pts;
    const given = String(answers[q.id] ?? "").trim().toLowerCase();
    const expected = String(q.correctAnswer ?? "").trim().toLowerCase();
    const isCorrect = Boolean(expected) && given === expected;
    if (isCorrect) earnedPoints += pts;
    breakdown.push({
      questionId: q.id,
      correct: isCorrect,
      expected: q.correctAnswer || undefined,
    });
  }

  const maxGrade = assignment.maxGrade || totalPoints || 100;
  const scorePercent = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 100;
  const numericGrade = Math.round((scorePercent / 100) * maxGrade);
  const passed = scorePercent >= 50;

  const submission = await prisma.assignmentSubmission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: assignment.id,
        studentId: student.id,
      },
    },
    update: {
      grade: numericGrade,
      gradedAt: new Date(),
      submittedAt: new Date(),
      submissionContent: JSON.stringify(answers),
      comments: `Auto-graded LMS quiz: ${scorePercent}% (${passed ? "Passed" : "Needs Review"})`,
    },
    create: {
      assignmentId: assignment.id,
      studentId: student.id,
      courseId,
      companyId,
      grade: numericGrade,
      gradedAt: new Date(),
      submissionContent: JSON.stringify(answers),
      comments: `Auto-graded LMS quiz: ${scorePercent}% (${passed ? "Passed" : "Needs Review"})`,
    },
  });

  await recordActivityOutcome({
    companyId,
    userId: auth.user.id,
    contextType: "ONLINE_COURSE",
    activity: {
      id: `lms-quiz-${assignment.id}`,
      title: assignment.title,
      topic: assignment.title,
      type: "MULTIPLE_CHOICE",
      points: 20,
      payload: {
        question: assignment.title,
        options: ["Pass", "Retry"],
        correctIndex: 0,
      },
    },
    response: { selectedIndex: passed ? 0 : 1 },
  }).catch(() => {});

  return formatResponse(
    true,
    {
      submissionId: submission.id,
      scorePercent,
      numericGrade,
      maxGrade,
      passed,
      breakdown,
    },
    passed ? "Quiz passed!" : "Quiz submitted. Review feedback and retry if needed.",
    200
  );
});
