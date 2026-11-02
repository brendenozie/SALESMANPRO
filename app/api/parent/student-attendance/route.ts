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

  if (!studentId) return formatResponse(false, null, "Missing studentId", 400);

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

  const cacheKey = `parent:studentAttendance:${studentId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  try {
    const attendance = await prisma.attendanceRecord.findMany({
      where: {
        OR: [{ studentId: studentId }, { student: { userId: studentId } }],
      },
      orderBy: { date: "desc" },
      take: 30, // Last 30 school days
      select: {
        date: true,
        status: true,
        reason: true,
      },
    });

    const stats = {
      present: attendance.filter((a) => a.status === "PRESENT").length,
      absent: attendance.filter((a) => a.status === "ABSENT").length,
      late: attendance.filter((a) => a.status === "TARDY").length,
      excused: attendance.filter((a) => a.status === "EXCUSED").length,
    };

    try {
      await cacheSet(cacheKey, { stats, history: attendance }, 60);
    } catch (e) {}
    return formatResponse(true, { stats, history: attendance });
  } catch (error) {
    return formatResponse(false, null, "Internal Server Error", 500);
  }
};

export const GET = withApiHandler(getHandler, { requireAuth: true });
