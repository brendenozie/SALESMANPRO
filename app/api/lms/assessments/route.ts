import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { ACTIVE_ENROLMENT, courseScope, LMS_MANAGE, LMS_MODELS, LMS_VIEW, LmsError, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { NO_DEADLINE, presentAssessment, ASSESSMENT_INCLUDE } from "@/lib/lms/assessments";
import { notifyLearners } from "@/lib/lms/notifications";
import { teacherRecord } from "@/lib/lms/teaching";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const questionSchema = z.object({
  id: z.string().optional().nullable(),
  questionText: z.string().trim().min(1, "Write every question.").max(2000),
  questionType: z.enum(["MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER", "ESSAY"]),
  options: z.array(z.string().trim().max(500)).max(10).optional(),
  correctAnswer: z.string().trim().max(500).optional().nullable(),
  points: z.coerce.number().min(0).max(1000).optional(),
});
const schema = z.object({
  companyId: z.string(),
  id: z.string().optional().nullable(),
  courseId: z.string(),
  title: z.string().trim().min(1, "Give it a title.").max(200),
  description: z.string().max(10_000).optional().nullable(),
  type: z.enum(["QUIZ", "PROJECT"]),
  dueDate: z.string().optional().nullable(),
  maxGrade: z.coerce.number().positive().max(10_000).optional(),
  published: z.boolean().optional(),
  questions: z.array(questionSchema).max(100).optional(),
});

const EDITOR = { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE };

async function ownAssessment(context: any, id: unknown) {
  const row = isValidObjectId(id as string) ? await prisma.courseAssignment.findFirst({ where: { id: String(id), course: { is: { companyId: context.companyId } } }, select: { id: true, courseId: true, status: true } }) : null;
  if (!row) throw new LmsError("Assessment not found", 404);
  await staffCourse(context.authContext, context.companyId, row.courseId);
  return row;
}

export const GET = withApiHandler(async (_request: Request, context: any) =>
  answer(async () => {
    await assertEducationModel(context.companyId, [...LMS_MODELS], "Assessments");
    const rows = await prisma.courseAssignment.findMany({
      where: { course: { is: { AND: [{ companyId: context.companyId }, await courseScope(context.authContext, context.companyId)] } } },
      include: ASSESSMENT_INCLUDE, orderBy: { createdAt: "desc" }, take: 500,
    });
    return formatResponse(true, rows.map(presentAssessment), null, 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_VIEW },
);

/** Creates an assessment, or saves one when `id` is given. */
export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, schema);
    if (!parsed.success) return parsed.response;
    const { id, courseId, type, title, published = false, questions = [] } = parsed.data;
    const companyId = context.companyId;
    await assertEducationModel(companyId, [...LMS_MODELS], "Assessments");
    const course = await staffCourse(context.authContext, companyId, courseId);
    const before = id ? await ownAssessment(context, id) : null;

    if (type === "QUIZ" && published && questions.length === 0) throw new LmsError("Add at least one question before publishing the quiz.", 400);
    const rows = questions.map((q, order) => {
      const options = q.questionType === "TRUE_FALSE" ? ["True", "False"] : q.questionType === "MULTIPLE_CHOICE" ? Array.from(new Set((q.options || []).filter(Boolean))) : [];
      const correct = q.questionType === "ESSAY" ? null : q.correctAnswer || null;
      if (q.questionType === "MULTIPLE_CHOICE" && options.length < 2) throw new LmsError(`Question ${order + 1} needs at least two choices.`, 400);
      if (options.length && !options.includes(correct || "")) throw new LmsError(`Choose the right answer for question ${order + 1}.`, 400);
      return { questionText: q.questionText, questionType: q.questionType, options, correctAnswer: correct, points: q.points || 1, order };
    });
    const due = parsed.data.dueDate ? new Date(parsed.data.dueDate) : NO_DEADLINE;
    if (Number.isNaN(due.getTime())) throw new LmsError("Choose a valid due date.", 400);
    const data = {
      title, description: parsed.data.description?.trim() || null, type, dueDate: due, maxGrade: parsed.data.maxGrade || 100, courseId: course.id,
      status: published ? ("Published" as const) : ("Draft" as const), isOnline: true, isPublished: published, autoGrade: type === "QUIZ" && rows.every((r) => Boolean(r.correctAnswer)),
    };
    const createdById = before ? null : await teacherRecord(companyId, course.id);
    const saved = await prisma.$transaction(async (tx) => {
      const row = before
        ? await tx.courseAssignment.update({ where: { id: before.id }, data })
        : await tx.courseAssignment.create({ data: { ...data, companyId, createdById: createdById! } });
      if (before) await tx.courseAssignmentQuestion.deleteMany({ where: { assignmentId: row.id } });
      for (const q of rows) await tx.courseAssignmentQuestion.create({ data: { ...q, assignmentId: row.id } });
      return row;
    });
    if (published && before?.status !== "Published") {
      const learners = await prisma.courseEnrollment.findMany({ where: { courseId: course.id, status: { in: [...ACTIVE_ENROLMENT] }, userId: { not: null } }, select: { userId: true }, take: 5000 });
      await notifyLearners({ companyId, courseId: course.id, userIds: learners.map((l) => l.userId), key: `lms-assessment:${saved.id}`, title: `New in ${course.title}: ${title}`, message: `${type === "QUIZ" ? "A quiz" : "An assignment"} was added to "${course.title}"${due < NO_DEADLINE ? `, due ${due.toLocaleDateString("en-GB", { dateStyle: "long" })}` : ""}.` });
    }
    const full = await prisma.courseAssignment.findUniqueOrThrow({ where: { id: saved.id }, include: ASSESSMENT_INCLUDE });
    return formatResponse(true, presentAssessment(full), before ? "Saved" : "Created", before ? 200 : 201);
  }),
  EDITOR,
);

export const DELETE = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const row = await ownAssessment(context, new URL(request.url).searchParams.get("id"));
    if (await prisma.assignmentSubmission.count({ where: { assignmentId: row.id } })) throw new LmsError("Learners have handed in work for this. Unpublish it instead, so their marks are kept.", 409);
    await prisma.courseAssignment.delete({ where: { id: row.id } });
    return formatResponse(true, { id: row.id }, "Deleted", 200);
  }),
  EDITOR,
);
