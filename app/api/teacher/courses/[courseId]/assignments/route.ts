// app/api/teacher/courses/[courseId]/assignments/route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withTeacherApi } from "@/lib/school/teacherApi";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Define ExamType enum for validation
enum ExamType {
  QUIZ = 'QUIZ',
  MIDTERM = 'MIDTERM',
  FINAL = 'FINAL',
  HOMEWORK = 'HOMEWORK',
  PROJECT = 'PROJECT',
  OTHER = 'OTHER',
}

// GET /api/teacher/courses/[courseId]/assignments
async function getAssignments(request: Request, { params }: { params: { courseId: string } }) {
  const { courseId } = params;
    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const educatorId = searchParams.get('educatorId');

  if (!courseId || !educatorId) {
    return formatResponse(false, null, 'Missing courseId or educatorId', 400);
  }

  try {
    const educator = await prisma.educator.findUnique({
      where: { userId: educatorId },
      select: { id: true, companyId: true, user: { select: { name: true, email: true, role: true } } },
    });

    if (!educator || !educator.user) {
      return formatResponse(false, null, 'Educator not found', 404);
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        description: true,
        academicLevels: { select: { academicLevel: { select: { id: true, name: true } } } },
      },
    });

    if (!course) {
      return formatResponse(false, null, 'Course not found', 404);
    }

    const assignments = await prisma.courseAssignment.findMany({
      take: 200,
      where: {
        courseId,
        companyId: educator.companyId,
        // OR: [
        //   { type: 'HOMEWORK' },
        //   { type: 'PROJECT' },
        //   { type: 'QUIZ' },
        //   { type: 'OTHER' },
        // ],
      },
      include: { _count: { select: { submissions: true } }, course: true, classroom: true },
      orderBy: { publishedAt: 'asc' },
    });

    const formattedAssignments = assignments.map(a => ({
      id: a.id,
      title: a.title,
      description: a.description,
      dueDate: a.dueDate.toISOString().split('T')[0],
      publishedAt: a.publishedAt.toISOString().split('T')[0],
      maxGrade: a.maxGrade,
      isPublished: a.isPublished,
      location: a.location,
      instructions: a.instructions,
      startTime: a.startTime,
      endTime: a.endTime,
      classroomId: a.classroomId,
      classroomName: a.classroom ? a.classroom.name : null,
      durationMinutes: a.durationMinutes,
      autoGrade: a.autoGrade,
      status: a.type,
      submissionCount: a._count.submissions,
      displayStatus: ['HOMEWORK', 'PROJECT', 'QUIZ'].includes(a.type) ? 'Published' : 'Draft',
    }));

    const academicLevel = course.academicLevels[0]?.academicLevel ?? { id: 'N/A', name: 'No Academic Level' };

    return formatResponse(true, {
      course: { id: course.id, title: course.title, academicLevelId: academicLevel.id, academicLevelName: academicLevel.name },
      assignments: formattedAssignments,
    }, 'Assignments fetched successfully', 200);

  } catch (error: any) {
    console.error('Error fetching course assignments:', error);
    return formatResponse(false, null, "Failed to fetch assignments", 500);
  }
}

// POST /api/teacher/courses/[courseId]/assignments
async function postAssignment(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, title, description, dueDate, maxGrade, status, courseId, educatorId,
    isOnline, durationMinutes, location, instructions, startTime, endTime, classroomId, autoGrade, isPublished
  } = body;

  // Validation
  if (!title || !dueDate || !status || !courseId || !educatorId) {
    return formatResponse(false, null, 'Missing required assignment data', 400);
  }

  const examType = status.toUpperCase() as ExamType;
  if (!(Object.values(ExamType) as string[]).includes(examType)) {
    return formatResponse(false, null, `Invalid assignment status. Must be one of: ${Object.values(ExamType).join(', ')}`, 400);
  }

  // Combine date and time if startTime is provided
  let finalDueDate = new Date(dueDate);
  if (startTime) {
    const [hours, minutes] = startTime.split(':');
    finalDueDate.setHours(parseInt(hours), parseInt(minutes));
  }

  const parsedDueDate = new Date(finalDueDate);
  if (isNaN(parsedDueDate.getTime())) return formatResponse(false, null, 'Invalid due date format', 400);

  try {

    const educator = context.teacher;
    if (id && !(await prisma.courseAssignment.findFirst({ where: { id, companyId: educator.companyId, courseId }, select: { id: true } }))) {
      return formatResponse(false, null, 'Assignment not found', 404);
    }

    const assignmentData = {
      title,
      description,
      dueDate: parsedDueDate,
      maxGrade: maxGrade,
      type: examType,
      courseId,
      ...(id ? {} : { createdById: educator.id }),
      companyId: educator.companyId,
      isOnline: isOnline || status === 'QUIZ',
      durationMinutes: durationMinutes ? parseInt(durationMinutes) : null,
      location: location || null,
      instructions: instructions || null,
      startTime: null,
      endTime: endTime && !isNaN(new Date(endTime).getTime()) ? new Date(endTime) : null,
      classroomId: classroomId || null,
      autoGrade: autoGrade || false,
      isPublished: isPublished || false,
      // Pupils only see published work. A draft is saved with isPublished false.
      status: isPublished === false ? ('Draft' as const) : ('Published' as const),
    };

    let assignment;
    if (id) {
      assignment = await prisma.courseAssignment.update({ where: { id }, data: { ...assignmentData, updatedAt: new Date() } });
    } else {
      assignment = await prisma.courseAssignment.create({ data: { ...assignmentData, createdById: educator.id } });
    }

    const formattedAssignment = {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      dueDate: assignment.dueDate.toISOString().split('T')[0],
      maxGrade: assignment.maxGrade,
      publishedAt: assignment.publishedAt,
      isPublished: assignment.isPublished,
      status: assignment.type,
      submissionCount: 0,
      displayStatus: ['HOMEWORK', 'PROJECT', 'QUIZ'].includes(assignment.type) ? 'Published' : 'Draft',
    };

    return formatResponse(true, formattedAssignment, id ? 'Assignment updated successfully' : 'Assignment created successfully', id ? 200 : 201);

  } catch (error: any) {
    console.error('Error saving assignment:', error);
    return formatResponse(false, null, "Failed to save assignment", 500);
  }
}

// DELETE /api/teacher/assignments/[assignmentId]
async function deleteAssignment(request: Request, context: any) {
  const assignmentId = context.params.assignmentId || new URL(request.url).searchParams.get('assignmentId');
  if (!isValidObjectId(assignmentId)) {
    return formatResponse(false, null, 'Missing assignmentId', 400);
  }

  try {
    const assignmentToDelete = await prisma.courseAssignment.findUnique({
      where: { id: assignmentId },
      select: { courseId: true, companyId: true, createdById: true },
    });

    if (!assignmentToDelete || assignmentToDelete.companyId !== context.companyId || (context.scope && assignmentToDelete.createdById !== context.teacher.id)) {
      return formatResponse(false, null, 'Assignment not found or unauthorized to delete', 404);
    }

    await prisma.courseAssignment.delete({ where: { id: assignmentId } });

    return formatResponse(true, null, 'Assignment deleted successfully', 200);
  } catch (error: any) {
    console.error('Error deleting assignment:', error);
    return formatResponse(false, null, "Failed to delete assignment", 500);
  }
}

// Export handlers wrapped with withApiHandler
export const GET = withTeacherApi(getAssignments);
export const POST = withTeacherApi(postAssignment);
export const DELETE = withTeacherApi(deleteAssignment);
