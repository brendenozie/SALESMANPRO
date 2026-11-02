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
  const assignmentId = searchParams.get("assignmentId");
  const studentId = searchParams.get("studentId");

  if (!assignmentId || !studentId) {
    return formatResponse(false, null, "Missing IDs", 400);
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

  const cacheKey = `parent:assignmentDetails:${assignmentId}:${studentId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  try {
    const assignment = await prisma.courseAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        course: { select: { title: true } },
        submissions: {
          where: { 
            OR: [{ studentId }, { student: { userId: studentId } }]
          },
          select: {
            submittedAt: true,
            grade: true,
          }
        }
      }
    });

    if (!assignment) return formatResponse(false, null, "Assignment not found", 404);

    try {
      await cacheSet(cacheKey, assignment, 60);
    } catch (e) {}

    return formatResponse(true, assignment);
  } catch (error) {
    return formatResponse(false, null, "Internal Server Error", 500);
  }
};

export const GET = withApiHandler(getHandler, { requireAuth: true });
