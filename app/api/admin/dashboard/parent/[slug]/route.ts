import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

const getHandler = async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const requestedUserId = searchParams.get("userId");
  const slug = context?.params?.slug;
  const actor = context?.user;

  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const actorRole = String(actor.role || "").toUpperCase();
  const isSuperAdmin = actorRole === "SUPER_ADMIN";
  const isSchoolLeadership = ["SUPER_ADMIN", "ADMIN", "SCHOOL_ADMIN", "HEAD_TEACHER"].includes(actorRole);

  // Resolve tenant strictly from [slug]
  const company = slug
    ? await prisma.company.findUnique({ where: { slug }, select: { id: true } })
    : null;
  if (!company) {
    return formatResponse(false, null, "School not found", 404);
  }

  // Enforce tenant boundary for non-super-admins
  if (!isSuperAdmin && actor.companyId && actor.companyId !== company.id) {
    return formatResponse(false, null, "Forbidden: Cross-tenant parent data access denied", 403);
  }

  // Non-leadership users (e.g. PARENT) may ONLY query their own userId
  const parentUserId = requestedUserId || actor.id;
  if (!isSchoolLeadership && parentUserId !== actor.id) {
    return formatResponse(false, null, "Forbidden: You may only access your own children's records", 403);
  }

  try {
    // 1. Find Parent scoped strictly to this tenant and their children with their active Classroom
    const cacheKey = buildTenantCacheKey(company.id, `parent:${parentUserId}`, {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const parent = await prisma.parent.findFirst({
      where: { userId: parentUserId, companyId: company.id },
      include: {
        children: {
          include: {
            StudentAcademicLevel: {
              orderBy: { assignedAt: "desc" },
              take: 1,
              include: {
                academicLevel: { select: { id: true, name: true } },
                classRoom: {
                  select: {
                    id: true,
                    name: true,
                    courseEducatorAssignments: {
                      include: {
                        course: {
                          include: {
                            assignments: {
                              where: { status: "Published", dueDate: { gte: new Date() } },
                            },
                            classSchedules: {
                              include: {
                                educator: { include: { user: { select: { name: true } } } },
                                course: { select: { id: true, title: true } },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            AttendanceRecord: { take: 1, orderBy: { date: "desc" } },
            Grade: { take: 1, orderBy: { createdAt: "desc" } },
          },
        },
      },
    });

    if (!parent) return formatResponse(false, null, "Parent not found", 404);

    const now = new Date();
    const currentDay = now.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();

    const childrenSummaries = parent.children.map((child) => {
      const activeLevel = child.StudentAcademicLevel[0];
      const classroom = activeLevel?.classRoom;
      const classroomCourses = classroom?.courseEducatorAssignments.map((cea) => cea.course) || [];

      const currentClass = classroomCourses
        .flatMap((c) => c.classSchedules)
        .filter((s) => s.classroomId === classroom?.id && s.dayOfWeek === currentDay)
        .find((s) => {
          const start = new Date(s.startTime);
          const end = new Date(s.endTime);
          const currentTime = now.getHours() * 60 + now.getMinutes();
          const startTime = start.getHours() * 60 + start.getMinutes();
          const endTime = end.getHours() * 60 + end.getMinutes();
          return currentTime >= startTime && currentTime <= endTime;
        });

      return {
        id: child.id,
        name: `${child.firstName} ${child.lastName}`,
        avatar: child.profilePicture,
        gradeLevel: activeLevel?.academicLevel?.name || "N/A",
        roomName: classroom?.name || "General",
        currentStatus: currentClass
          ? `In ${currentClass.course?.title || "Unknown Course"} with ${currentClass.educator?.user?.name || "Teacher"}`
          : "No active class",
        totalPendingTasks: classroomCourses.reduce((acc, c) => acc + c.assignments.length, 0),
        recentGrade: child.Grade[0]?.gradeValue || null,
        lastAttendance: child.AttendanceRecord[0]?.status || "No data",
      };
    });

    const stats = {
      totalChildren: childrenSummaries.length,
      familyPendingTasks: childrenSummaries.reduce((acc, c) => acc + c.totalPendingTasks, 0),
      attendanceAlerts: childrenSummaries.filter((c) => c.lastAttendance === "ABSENT").length,
    };

    try {
      await cacheSet(cacheKey, { stats, children: childrenSummaries }, 60);
    } catch (e) {
      console.error("Failed to cache parent dashboard data:", e);
    }

    return formatResponse(true, { stats, children: childrenSummaries });
  } catch (error) {
    console.error("Dashboard API Error:", error);
    return formatResponse(false, null, "Aggregation failed", 500);
  }
};

export const GET = withApiHandler(getHandler);
