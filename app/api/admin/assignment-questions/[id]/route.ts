import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";
import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const VALID_QUESTION_TYPES = [
  "MULTIPLE_CHOICE",
  "TRUE_FALSE",
  "SHORT_ANSWER",
  "ESSAY",
  "FILL_IN_THE_BLANK",
  "MATCHING",
  "NUMERIC",
] as const;

const questionPatchSchema = z.object({
  questionText: z.string().min(1).max(5000).optional(),
  imageUrl: z.string().max(2000).optional().nullable(),
  videoUrl: z.string().max(2000).optional().nullable(),
  questionType: z.enum(VALID_QUESTION_TYPES).optional(),
  options: z.any().optional(),
  correctAnswer: z.any().optional(),
  points: z.number().nonnegative().optional(),
  order: z.number().int().nonnegative().optional(),
});

const QUESTION_SELECT = {
  id: true,
  questionText: true,
  imageUrl: true,
  videoUrl: true,
  questionType: true,
  options: true,
  correctAnswer: true,
  points: true,
  order: true,
  createdAt: true,
  updatedAt: true,
  examId: true,
  exam: {
    select: {
      title: true,
      course: { select: { title: true } },
    },
  },
};

const flatten = (q: any) => ({
  ...q,
  examTitle: q.exam?.title || "N/A",
  examCourseTitle: q.exam?.course?.title || "N/A",
  exam: undefined,
});

export const GET = withApiHandler(async (_request, context) => {
  const { id } = context.params || {};
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const cacheKey = `tenant:${companyId}:examQuestion:${id}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, null, 200);
  } catch (e) { }

  const question = await prisma.examQuestion.findFirst({
    where: { id, exam: { companyId } },
    select: QUESTION_SELECT,
  });

  if (!question) return formatResponse(false, null, "Question not found", 404);

  const responseData = flatten(question);
  try {
    await cacheSet(cacheKey, responseData, 120);
  } catch (e) { }
  return formatResponse(true, responseData, null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { id: "examQuestion", examId: "exam" } });

export const PATCH = withApiHandler(async (request, context) => {
  const { id } = context.params || {};
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const parsed_body = await parseJsonBody(request, questionPatchSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data;

  if (body.questionType === "MULTIPLE_CHOICE" && (!body.options || body.options.length === 0)) {
    return formatResponse(false, null, "Multiple choice requires options", 400);
  }

  try {
    const existing = await prisma.examQuestion.findFirst({
      where: { id, exam: { companyId } },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Question not found", 404);
    }

    const updated = await prisma.examQuestion.update({
      where: { id },
      data: {
        ...(body.questionText !== undefined ? { questionText: body.questionText } : {}),
        ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl } : {}),
        ...(body.videoUrl !== undefined ? { videoUrl: body.videoUrl } : {}),
        ...(body.questionType !== undefined ? { questionType: body.questionType } : {}),
        ...(body.options !== undefined ? { options: body.options } : {}),
        ...(body.correctAnswer !== undefined ? { correctAnswer: body.correctAnswer } : {}),
        ...(body.points !== undefined ? { points: body.points } : {}),
        ...(body.order !== undefined ? { order: body.order } : {}),
      },
      select: QUESTION_SELECT,
    });

    try {
      await cacheDel(`tenant:${companyId}:examQuestion:${id}`);
      await cacheDel(`admin:assignment-questions:*`);
    } catch (e) { }
    return formatResponse(true, flatten(updated), null, 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Question not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "examQuestion", examId: "exam" } });

export const DELETE = withApiHandler(async (_request, context) => {
  const { id } = context.params || {};
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  try {
    const existing = await prisma.examQuestion.findFirst({
      where: { id, exam: { companyId } },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Question not found", 404);
    }

    await prisma.examQuestion.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${companyId}:examQuestion:${id}`);
      await cacheDel(`admin:assignment-questions:*`);
    } catch (e) { }
    return formatResponse(true, { deletedId: id }, "Question deleted successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Question not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "examQuestion", examId: "exam" } });
