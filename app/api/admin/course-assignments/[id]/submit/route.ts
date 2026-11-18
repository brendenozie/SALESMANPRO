import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// // // app/api/course-assignments/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";


// Scoped to context.companyId
export const POST = withApiHandler(async (req: Request, { params }) => {
  const assignmentId = params.id;
  const { studentId, courseId, companyId, responses } = await req.json();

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
      await cacheDel(`tenant:${params.id}:submit:*`);
      await cacheDel(`admin:submit:*`);
    } catch (e) {}
    return formatResponse(true, { submissionId: submission.id, score: submission.grade }, "Submitted", 201);
});


export const GET = withApiHandler(async (_req: Request, { params }) => {
  
    const cacheKey = buildTenantCacheKey(params.id, "submit", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const assignment = await prisma.courseAssignment.findUnique({
    where: { id: params.id },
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