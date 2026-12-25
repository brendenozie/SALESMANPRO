/** lib/lms/assessments.ts: quizzes and assignments as the academy's screens show them. */
import type { Prisma } from "@prisma/client";

/** The table requires a due date. Self-paced work gets this one, and screens show "No deadline". */
export const NO_DEADLINE = new Date("2099-12-31T00:00:00.000Z");
export const hasDeadline = (date: Date | string) => new Date(date).getTime() < NO_DEADLINE.getTime();

export const ASSESSMENT_INCLUDE = {
  course: { select: { title: true } },
  courseAssignmentQuestions: { orderBy: { order: "asc" } },
  submissions: { select: { grade: true } },
} satisfies Prisma.CourseAssignmentInclude;

export const presentAssessment = (a: Prisma.CourseAssignmentGetPayload<{ include: typeof ASSESSMENT_INCLUDE }>) => ({
  id: a.id, courseId: a.courseId, courseTitle: a.course.title, title: a.title, description: a.description || "",
  type: a.type === "QUIZ" ? ("QUIZ" as const) : ("PROJECT" as const),
  dueDate: hasDeadline(a.dueDate) ? a.dueDate.toISOString() : null, maxGrade: a.maxGrade || 100, published: a.status === "Published",
  handedIn: a.submissions.length, toMark: a.submissions.filter((s) => s.grade == null).length,
  questions: a.courseAssignmentQuestions.map((q) => ({ id: q.id, questionText: q.questionText, questionType: String(q.questionType), options: q.options || [], correctAnswer: q.correctAnswer || "", points: q.points ?? 1 })),
});
export type Assessment = ReturnType<typeof presentAssessment>;
