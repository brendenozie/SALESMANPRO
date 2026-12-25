import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeStudent } from "@/lib/school/portalAccess";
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
  const access = await authorizeStudent(sessionUser, studentId);
  if (!access.ok) return formatResponse(false, null, access.message, access.status);

  const cacheKey = `parent:assignmentDetails:${assignmentId}:${studentId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  try {
    const assignment = await prisma.courseAssignment.findFirst({
      where: { id: assignmentId, status: "Published", course: { companyId: access.student.companyId } },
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
