import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { scoreToCbcRating } from "@/lib/school/cbcEngine";
import { RELEASED_GRADES } from "@/lib/school/portalAccess";
import { markPercent, registerSummary } from "@/lib/school/portalData";
import { cacheGet, cacheSet } from "@/lib/cache";

const getHandler = async (request: Request, context: any) => {
  const sessionUser = context?.user;
  if (!sessionUser) {
    return formatResponse(false, null, "Unauthorized: Valid session required", 401);
  }

  const { searchParams } = new URL(request.url);

  // Strict Tenant & Identity Isolation:
  // If caller is a PARENT, they can only view their own children.
  // Query param ?userId= cannot override session identity unless caller is an admin.
  let targetParentUserId = sessionUser.id;

  if (sessionUser.role === "ADMIN" || sessionUser.role === "SUPER_ADMIN") {
    const requestedUserId = searchParams.get("userId");
    if (requestedUserId) {
      targetParentUserId = requestedUserId;
    }
  }

  const cacheKey = `parent:children:${targetParentUserId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  try {
    // 1. Fetch Parent and all their Children with necessary relations
    const parentData = await prisma.parent.findUnique({
      where: { userId: targetParentUserId },
      include: {
        children: {
          include: {
            Grade: {
              where: RELEASED_GRADES,
              select: { score: true, maxScore: true },
            },
            StudentAcademicLevel: {
              orderBy: { assignedAt: "desc" },
              take: 1,
              include: {
                academicLevel: { select: { name: true } },
              },
            },
            Company: { select: { name: true } },
            enrolledCourses: {
              include: {
                course: {
                  include: {
                    assignments: {
                      where: { status: "Published" },
                    },
                  },
                },
              },
            },
            assignmentSubmission: {
              select: { assignmentId: true },
            },
          },
        },
      },
    });

    if (!parentData) {
      return formatResponse(false, null, "Parent profile not found", 404);
    }

    // If admin is requesting, ensure the parent belongs to the admin's company
    if (
      sessionUser.role === "ADMIN" &&
      sessionUser.companyId &&
      parentData.companyId !== sessionUser.companyId
    ) {
      return formatResponse(false, null, "Forbidden: Parent does not belong to your school", 403);
    }

    // 2. Map and Calculate Statistics for each child
    const registers = new Map(
      await Promise.all(parentData.children.map(async (c) => [c.id, await registerSummary(c.id, c.companyId || parentData.companyId || "")] as const)),
    );
    const childrenProfiles = parentData.children.map((student) => {
      // Null while the school has not taken a register this term.
      const attendanceRate = registers.get(student.id)?.rate ?? null;
      const percents = student.Grade.map((g) => markPercent(g.score, g.maxScore));
      const average = percents.length ? percents.reduce((a, b) => a + b, 0) / percents.length : null;

      // Pending assignments
      const allAssignmentIds = student.enrolledCourses.flatMap((ec) =>
        ec.course.assignments.map((a) => a.id),
      );
      const submittedIds = new Set(
        student.assignmentSubmission.map((s) => s.assignmentId),
      );
      const pendingCount = allAssignmentIds.filter(
        (id) => !submittedIds.has(id),
      ).length;

      // Age calculation
      const birth = student.dateOfBirth ? new Date(student.dateOfBirth) : null;
      const now = new Date();
      const age =
        birth && !Number.isNaN(birth.getTime())
          ? now.getFullYear() - birth.getFullYear() - (now < new Date(now.getFullYear(), birth.getMonth(), birth.getDate()) ? 1 : 0)
          : null;

      return {
        id: student.id,
        userId: student.userId,
        name: `${student.firstName} ${student.lastName}`.trim(),
        admissionNumber: student.admissionNumber,
        age: age,
        grade:
          student.StudentAcademicLevel[0]?.academicLevel?.name ||
          student.currentClass ||
          "Unassigned",
        schoolName: student.Company?.name || "School",
        profileImageUrl: student.profilePicture || null,
        attendance: attendanceRate,
        avgGrade: average === null ? "N/A" : scoreToCbcRating(average).code,
        pendingAssignments: pendingCount,
        lastActivity:
          student.updatedAt?.toISOString() || new Date().toISOString(),
      };
    });

    // 3. Aggregate Global Family Stats
    const familyStats = {
      totalChildren: childrenProfiles.length,
      avgFamilyAttendance: (() => {
        const rates = childrenProfiles.map((c) => c.attendance).filter((r): r is number => r !== null);
        return rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null;
      })(),
      totalFamilyPending: childrenProfiles.reduce(
        (acc, curr) => acc + curr.pendingAssignments,
        0,
      ),
    };

    try {
      await cacheSet(
        cacheKey,
        { stats: familyStats, children: childrenProfiles },
        60,
      );
    } catch (e) {}

    return formatResponse(true, {
      stats: familyStats,
      children: childrenProfiles,
    });
  } catch (error) {
    console.error("My Children API Error:", error);
    return formatResponse(false, null, "Internal Server Error", 500);
  }
};

export const GET = withApiHandler(getHandler, { requireAuth: true });
