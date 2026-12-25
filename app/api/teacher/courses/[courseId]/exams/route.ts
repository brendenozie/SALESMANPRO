import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withTeacherApi } from "@/lib/school/teacherApi";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
import { ExamType } from "@prisma/client"; // Use the enum from Prisma client

// GET /api/teacher/courses/[courseId]/exams
async function getExams(request: Request, { params }: { params: { courseId: string } }) {
  const { courseId } = params;
    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  
  // Extract context from query params
  const educatorId = searchParams.get('educatorId');
  // const companyId = searchParams.get('companyId');
  const classroomId = searchParams.get('classroomId');

  if (!courseId || !educatorId ) {
    return formatResponse(false, null, 'Missing courseId, educatorId, or companyId', 400);
  }

  try {
    // 1. Verify educator exists and belongs to the company
    const educator = await prisma.educator.findUnique({
      where: { userId: educatorId },
      select: { id: true, companyId: true },
    });

    if (!educator ) {
      return formatResponse(false, null, 'Educator not found or unauthorized', 404);
    }

    // 2. Fetch exams scoped to this course, educator, and (optionally) classroom
    const exams = await prisma.exam.findMany({
      take: 200,
      where: {
        courseId,
        companyId: educator.companyId,
        // createdByEducatorId: educatorId,
        // ...(classroomId && { classroomId }), // Only filter by classroom if provided
      },
      include: {
        _count: { select: { submissions: true } },
        classroom: { select: { name: true } },
      },
      orderBy: { date: 'desc' },
    });

    // 3. Format response for the TeacherExamsClientPage
    const formattedExams = exams.map(exam => ({
      id: exam.id,
      title: exam.title,
      description: exam.description,
      date: exam.date.toISOString(),
      startTime: exam.startTime?.toISOString(),
      endTime: exam.endTime?.toISOString(),
      location: exam.location,
      type: exam.type,
      totalPoints: exam.totalPoints,
      isPublished: exam.isPublished,
      isOnline: exam.isOnline,
      submissionCount: exam._count.submissions,
      classroomName: exam.classroom?.name || 'General',
    }));

    // Fetch course details for the header
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { title: true }
    });

    return formatResponse(true, {
      course,
      exams: formattedExams,
    }, 'Exams fetched successfully', 200);

  } catch (error: any) {
    console.error('Error fetching exams:', error);
    return formatResponse(false, null, "Failed to fetch exams", 500);
  }
}

// POST /api/teacher/courses/[courseId]/exams
async function postExam(request: Request, context: any) {
  const companyId = context.companyId;
  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { 
      id, // Presence of ID determines Update vs Create
      title, 
      description, 
      date, 
      startTime, 
      endTime, 
      location,
      type, 
      totalPoints, 
      isPublished,
      isOnline,
      durationMinutes,
      autoGrade,
      courseId, 
      classroomId 
    } = body;

    // Validation
    if (!title || !date || !courseId) {
      return formatResponse(false, null, 'Missing required exam fields', 400);
    }

    const examData: any = {
      title,
      description,
      date: new Date(date),
      startTime: startTime ? new Date(startTime) : null,
      endTime: endTime ? new Date(endTime) : null,
      location,
      type: type as ExamType,
      totalPoints: parseFloat(totalPoints) || 100,
      isPublished: Boolean(isPublished),
      isOnline: Boolean(isOnline),
      durationMinutes: durationMinutes ? parseInt(durationMinutes) : null,
      autoGrade: Boolean(autoGrade),
      courseId,
      companyId,
      classroomId: classroomId || null,
    };

    let exam;
    if (id) {
      if (!(await prisma.exam.findFirst({ where: { id, companyId, courseId }, select: { id: true } }))) return formatResponse(false, null, 'Exam not found', 404);
      // Update existing exam
      exam = await prisma.exam.update({
        where: { id },
        data: { ...examData, updatedAt: new Date() }
      });
    } else {
      // Create new exam
      exam = await prisma.exam.create({
        data: { ...examData, createdByEducatorId: context.teacher.id }
      });
    }

    return formatResponse(true, exam, id ? 'Exam updated successfully' : 'Exam created successfully', id ? 200 : 201);

  } catch (error: any) {
    console.error('Error saving exam:', error);
    return formatResponse(false, null, "Failed to save exam", 500);
  }
}

// DELETE /api/teacher/courses/[courseId]/exams/[examId] (Usually handled in a /[examId] sub-route)
// For simplicity in one file, we can check for examId in query or path
async function deleteExam(request: Request, context: any) {
  const { searchParams } = new URL(request.url);
  const examId = searchParams.get('examId');

  if (!isValidObjectId(examId)) {
    return formatResponse(false, null, 'Missing examId', 400);
  }

  try {
    // Check ownership before deleting
    const exam = await prisma.exam.findUnique({
      where: { id: examId! },
      select: { createdByEducatorId: true, companyId: true }
    });

    if (!exam || exam.companyId !== context.companyId || (context.scope && exam.createdByEducatorId !== context.teacher.id)) {
      return formatResponse(false, null, 'Exam not found or unauthorized', 404);
    }

    await prisma.exam.delete({ where: { id: examId! } });
    return formatResponse(true, null, 'Exam deleted successfully', 200);

  } catch (error: any) {
    console.error('Error deleting exam:', error);
    return formatResponse(false, null, "Failed to delete exam", 500);
  }
}

export const GET = withTeacherApi(getExams);
export const POST = withTeacherApi(postExam);
export const DELETE = withTeacherApi(deleteExam);