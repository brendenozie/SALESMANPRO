import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { cacheGet, cacheSet } from "@/lib/cache";

const getHandler = async (request: Request, context: any) => {
  const sessionUser = context?.user;
  if (!sessionUser) {
    return formatResponse(false, null, "Unauthorized: Valid session required", 401);
  }

  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("studentId");

  if (!studentId) {
    return formatResponse(false, null, "Missing studentId", 400);
  }

  // Security: If caller is a PARENT, verify this student belongs to the parent
  if (sessionUser.role === "PARENT") {
    const parentProfile = await prisma.parent.findUnique({
      where: { userId: sessionUser.id },
      select: { id: true },
    });

    if (!parentProfile) {
      return formatResponse(false, null, "Parent profile not found", 404);
    }

    const isChild = await prisma.student.findFirst({
      where: {
        OR: [{ id: studentId }, { userId: studentId }],
        parentId: parentProfile.id,
      },
      select: { id: true },
    });

    if (!isChild) {
      return formatResponse(
        false,
        null,
        "Forbidden: You are not authorized to view this student's records",
        403,
      );
    }
  }

  const cacheKey = `parent:studentClasses:${studentId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  try {
    // 1. Get the Student and their most recent Academic Level/Room assignment
    const student = await prisma.student.findFirst({
      where: { 
        OR: [
          { id: studentId },
          { userId: studentId }
        ]
      },
      select: {
        id: true,
        companyId: true,
        firstName: true,
        lastName: true,
        currentClass: true,
        StudentAcademicLevel: {
          orderBy: { assignedAt: "desc" },
          take: 1,
          select: {
            academicLevelId: true,
            classRoomId: true,
            academicLevel: { select: { name: true } },
            classRoom: { select: { name: true } }
          }
        }
      }
    });

    const activeLevel = student?.StudentAcademicLevel[0];

    if (!student || !student.companyId) {
      return formatResponse(false, null, "Student not found", 404);
    }

    const academicLevelId = activeLevel?.academicLevelId;

    // 2. Fetch Courses mapped to this Academic Level or Student
    const courses = await prisma.course.findMany({
      where: {
        companyId: student.companyId,
        ...(academicLevelId ? {
          academicLevels: {
            some: {
              academicLevelId: academicLevelId
            }
          }
        } : {}),
      },
      include: {
        CourseEducatorAssignment: {
          include: {
            educator: {
              select: {
                id: true,
                specialty: true,
                user: { select: { name: true, email: true, image: true } }
              }
            }
          }
        },
        assignments: {
          where: { status: "Published" },
          orderBy: { dueDate: "asc" }
        }
      }
    });

    try {
      await cacheSet(cacheKey, courses, 60);
    } catch (e) {}

    return formatResponse(true, courses);
  } catch (error) {
    return formatResponse(false, null, "Internal Server Error", 500);
  }
};

export const GET = withApiHandler(getHandler, { requireAuth: true });
