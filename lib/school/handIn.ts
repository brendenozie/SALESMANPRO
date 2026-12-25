/** lib/school/handIn.ts: handing in homework as text, a link or answers. Every screen that submits homework uses it. */
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { authorizeStudent } from "@/lib/school/portalAccess";

export interface HandInInput {
  /** The pupil, or their user account. The signed-in pupil when left out. */
  studentId?: string | null;
  assignmentId?: string | null;
  submissionContent?: string | null;
  submissionUrl?: string | null;
  responses?: Array<{ questionId: string; responseText?: string | null; selectedOptions?: string[] }>;
}

export async function handInHomework(user: any, input: HandInInput) {
  const refuse = (status: number, message: string) => ({ ok: false as const, status, message });
  const access = await authorizeStudent(user, input.studentId || user?.id);
  if (!access.ok) return refuse(access.status, access.message);
  if (access.viewer === "PARENT") return refuse(403, "Homework is handed in from the pupil's own account.");
  const { student } = access;
  if (!isValidObjectId(input.assignmentId)) return refuse(400, "Choose the homework to hand in.");

  // The subject and school come from the homework, not from the page.
  const homework = await prisma.courseAssignment.findFirst({
    where: { id: input.assignmentId!, status: "Published", course: { companyId: student.companyId } },
    select: { id: true, courseId: true, classroomId: true, courseAssignmentQuestions: { select: { id: true } } },
  });
  if (!homework) return refuse(404, "This homework is not open.");
  if (homework.classroomId && !(await prisma.studentAcademicLevel.findFirst({ where: { studentId: student.id, classRoomId: homework.classroomId }, select: { id: true } }))) {
    return refuse(403, "This homework is for another class.");
  }

  const asked = new Set(homework.courseAssignmentQuestions.map((q) => q.id));
  const answers = (Array.isArray(input.responses) ? input.responses : []).filter((r) => asked.has(r?.questionId));
  const submissionContent = input.submissionContent?.trim() || null;
  const submissionUrl = input.submissionUrl?.trim() || null;
  if (submissionUrl && !/^(https?:\/\/|\/)/i.test(submissionUrl)) return refuse(400, "The link must start with https://");
  if (!submissionContent && !submissionUrl && !answers.length) return refuse(400, "Write your answer or add a file or link first.");

  const where = { assignmentId_studentId: { assignmentId: homework.id, studentId: student.id } };
  const earlier = await prisma.assignmentSubmission.findUnique({ where, select: { id: true, gradedAt: true, grade: true } });
  if (earlier && (earlier.gradedAt || earlier.grade !== null)) return refuse(409, "This homework has already been marked.");

  const responses = answers.map((r) => ({ questionId: r.questionId, responseText: r.responseText || null, selectedOptions: r.selectedOptions || [] }));
  const data = { submissionContent, submissionUrl, submittedAt: new Date() };
  if (earlier && responses.length) await prisma.assignmentQuestionResponse.deleteMany({ where: { submissionId: earlier.id } });
  const submission = await prisma.assignmentSubmission.upsert({
    where,
    update: { ...data, ...(responses.length ? { assignmentQuestionResponses: { create: responses } } : {}) },
    create: { ...data, assignmentId: homework.id, studentId: student.id, courseId: homework.courseId, companyId: student.companyId, ...(responses.length ? { assignmentQuestionResponses: { create: responses } } : {}) },
    select: { id: true, assignmentId: true, submittedAt: true, submissionUrl: true, submissionContent: true },
  });
  for (const key of [`tenant:${student.companyId}:assignment-submissions:*`, "admin:assignment-submissions:*", `student:${student.userId}:assignments*`]) await cacheDel(key).catch(() => {});
  return { ok: true as const, submission, student, replaced: Boolean(earlier) };
}
