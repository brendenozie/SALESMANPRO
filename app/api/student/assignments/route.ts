import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeStudent } from "@/lib/school/portalAccess";
import { cacheSet, cacheGet } from "@/lib/cache";
import { handInHomework } from "@/lib/school/handIn";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
// ✅ GET student assignments based on Classroom & Academic Level
const getAssignments = async (req: Request, context: any) => {
  const { searchParams } = new URL(req.url);
  const requested = searchParams.get("studentId") || context.user?.id;
  const courseId = searchParams.get("courseId");

  const access = await authorizeStudent(context.user, requested);
  if (!access.ok) return formatResponse(false, null, access.message, access.status);
  const { student: pupil } = access;

  const cacheKey = `student:${pupil.userId || pupil.id}:assignments:${courseId || "all"}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Assignments retrieved from cache", 200);
  } catch (e) {
    console.error("Failed to retrieve assignments from cache:", e);
  }

  try {
    // 1. Fetch Student and their current Classroom/Grade anchor
    const student = await prisma.student.findUnique({
      where: { id: pupil.id },
      select: {
        id: true,
        companyId: true,
        user: { select: { name: true, email: true } },
        StudentAcademicLevel: {
          orderBy: { assignedAt: "desc" },
          take: 1,
          select: {
            academicLevelId: true,
            classRoomId: true,
            academicLevel: { select: { name: true } },
          },
        },
      },
    });

    const activeLevel = student?.StudentAcademicLevel[0];

    if (!student || !activeLevel || !student.companyId) {
      return formatResponse(false, null, "Student or Classroom assignment not found", 404);
    }

    const { academicLevelId, classRoomId } = activeLevel;

    // 2. Fetch Courses linked to this Student's Grade
    const courses = await prisma.course.findMany({
      where: {
        companyId: student.companyId,
        academicLevels: { some: { academicLevelId } },
        ...(courseId && { id: courseId }),
      },
      select: {
        id: true,
        title: true,
        CourseEducatorAssignment: {
          where: { classRoomId: classRoomId },
          select: { educator: { select: { user: { select: { name: true } } } } },
          take: 1,
        },
        // 3. Fetch assignments filtered by Classroom
        assignments: {
          where: {
            // Published work for the whole subject or for this pupil's classroom. Drafts stay with the teacher.
            status: "Published",
            OR: [...(classRoomId ? [{ classroomId: classRoomId }] : []), { classroomId: { isSet: false } }, { classroomId: null }],
          },
          include: {
            submissions: {
              where: { studentId: student.id },
              select: {
                id: true,
                submissionUrl: true,
                submissionContent: true,
                grade: true,
                comments: true,
                submittedAt: true,
              },
            },
          },
          orderBy: { startTime: "asc" },
        },
      },
    });

    const now = new Date();

    // 4. Flatten assignments for the frontend
    const assignments = courses.flatMap((course) => {
      const teacherName = course.CourseEducatorAssignment[0]?.educator?.user?.name || "TBA";

      return course.assignments.map((assignment) => {
        const submission = assignment.submissions[0] || null;
        let status = "Not Submitted";

        if (submission) {
          if (submission.grade !== null) status = "Graded";
          else if (submission.submittedAt !== null) status = "Submitted";
        }

        if (status === "Not Submitted" && new Date(assignment.endTime || assignment.dueDate) < now) {
          status = "Overdue";
        }

        return {
          id: assignment.id,
          name: assignment.title,
          classId: course.id,
          className: course.title,
          teacher: teacherName,
          dueDate: assignment.endTime?.toISOString() || assignment.dueDate?.toISOString() || null,
          startTime: assignment.startTime?.toISOString(),
          status,
          type: assignment.type,
          totalPoints: assignment.maxGrade,
          grade: submission?.grade ?? null,
          feedback: submission?.comments ?? null,
          submissionUrl: submission?.submissionUrl ?? null,
          submissionContent: submission?.submissionContent ?? null,
          description: assignment.description,
          submittedAt: submission?.submittedAt?.toISOString() ?? null,
        };
      });
    });

    try {
      await cacheSet(cacheKey, {
      studentName: `${pupil.firstName} ${pupil.lastName}`.trim(),
      studentGradeLevel: activeLevel.academicLevel.name,
      assignments,
    }, 300); // Cache for 5 minutes
    } catch (e) {
      console.error("Failed to cache assignments data:", e);
    }

    return formatResponse(true, {
      studentName: `${pupil.firstName} ${pupil.lastName}`.trim(),
      studentGradeLevel: activeLevel.academicLevel.name,
      assignments,
    });
  } catch (error) {
    console.error("GET Assignments Error:", error);
    return formatResponse(false, null, "Internal Server Error", 500);
  }
};

// ✅ POST student submission
const submitAssignment = async (req: Request, context: any) => {
  const parsed_body = await parseJsonBody(req, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const result = await handInHomework(context.user, parsed_body.data as any);
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  return formatResponse(true, { message: "Assignment submitted successfully", submission: result.submission });
};

export const GET = withApiHandler(getAssignments);
export const POST = withApiHandler(submitAssignment);