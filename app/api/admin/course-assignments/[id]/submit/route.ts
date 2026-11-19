import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Scoped to context.companyId
export const POST = withApiHandler(async (req: Request, context: any) => {
  const assignmentId = context.params?.id;
    if (!isValidObjectId(assignmentId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { studentId, courseId, responses = [] } = body;

  // 1. Fetch assignment + questions
  const assignment = await prisma.courseAssignment.findUnique({
    where: { id: assignmentId },
    include: { courseAssignmentQuestions: true },
  });

  if (!assignment) return formatResponse(false, null, "Assignment not found", 404);

  // 2. Optimization: Map questions by ID for O(1) lookup
  const questionMap = new Map(assignment.courseAssignmentQuestions.map(q => [q.id, q]));
  
  let totalScore = 0;
  const responsesToCreate = [];

  // 3. Single-pass Grading
  for (const studentResp of responses) {
    const question = questionMap.get(studentResp.questionId);
    if (!question) continue;

    let isCorrect = false;
    if (question.questionType === "MULTIPLE_CHOICE") {
      isCorrect = studentResp.selectedOptions?.[0] === question.correctAnswer;
    } else if (question.questionType === "SHORT_ANSWER") {
      isCorrect = studentResp.responseText?.trim().toLowerCase() === question.correctAnswer?.trim().toLowerCase();
    }

    if (isCorrect && assignment.autoGrade) {
      totalScore += question.points || 0;
    }

    responsesToCreate.push({
      questionId: question.id,
      selectedOptions: studentResp.selectedOptions || [],
      responseText: studentResp.responseText || null,
      isCorrect, // Storing this saves re-calculating later
    });
  }

  // 4. Create Submission (Atomic)
  const submission = await prisma.assignmentSubmission.create({
    data: {
      assignmentId,
      studentId,
      courseId,
      companyId,
      grade: assignment.autoGrade ? totalScore : null,
      gradedAt: assignment.autoGrade ? new Date() : null,
      assignmentQuestionResponses: { create: responsesToCreate },
    },
    select: { id: true, grade: true }
  });

  try {
    await cacheDel(`tenant:${context.params?.id}:submit:*`);
    await cacheDel(`admin:submit:*`);
  } catch (e) {}
  return formatResponse(true, { submissionId: submission.id, score: submission.grade }, "Submitted", 201);
});

export const GET = withApiHandler(async (_req: Request, context: any) => {
  const assignmentId = context.params?.id;
    if (!isValidObjectId(assignmentId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const cacheKey = buildTenantCacheKey(assignmentId, "submit", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const assignment = await prisma.courseAssignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      title: true,
      description: true,
      dueDate: true,
      maxGrade: true,
      course: {
        select: {
          id: true,
          title: true,
          CourseEducatorAssignment: {
            take: 1,
            select: { educator: { select: { user: { select: { name: true } } } } }
          },
          academicLevels: {
            select: { academicLevel: { select: { id: true, name: true, sortOrder: true } } }
          }
        }
      },
      _count: { select: { submissions: true } }
    }
  });

  if (!assignment) return formatResponse(false, null, "Not found", 404);

  try {      
    await cacheSet(cacheKey, {
      ...assignment,
      courseInstructorName: assignment.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "N/A",
      totalSubmissions: assignment._count.submissions
    }, 60);
  } catch (e) {}

  // Formatting logic remains but is faster due to smaller DB payload
  return formatResponse(true, {
    ...assignment,
    courseInstructorName: assignment.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "N/A",
    totalSubmissions: assignment._count.submissions
  });
});

export const DELETE = withApiHandler(async (_req, context: any) => {
  const assignmentId = context.params?.id;
    if (!isValidObjectId(assignmentId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  try {
    await prisma.courseAssignment.delete({ where: { id: assignmentId } });
    
    try {
      await cacheDel(`tenant:${assignmentId}:submit:*`);
      await cacheDel(`admin:submit:*`);
    } catch (e) {}
    return formatResponse(true, null, "Deleted", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return formatResponse(false, null, "Cannot delete: Submissions exist.", 409);
    }
    return formatResponse(false, null, "Error deleting", 500);
  }
});
