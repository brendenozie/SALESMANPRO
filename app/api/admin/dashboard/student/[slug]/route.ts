import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { badgeNames } from "@/lib/school/badges";
import { scoreToCbcRating } from "@/lib/school/cbcEngine";
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

export const GET = withApiHandler(
  async (
    request: NextRequest,
    context,
    routeContext: { params: Promise<{ slug: string }> | { slug: string } }
  ) => {
    const resolvedParams = await Promise.resolve(routeContext.params);
    const slug = resolvedParams.slug;
    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get("userId");
    const role = (context.user?.role || "").toUpperCase();

    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true },
    });

    if (!company) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    if (requestedUserId && requestedUserId !== context.user!.id) {
      if (!["SUPER_ADMIN", "ADMIN", "STAFF"].includes(role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (role !== "SUPER_ADMIN") {
        const scope = await resolveAuthorizedCompany(context.user as any, company.id);
        if (!scope.authorized) {
          return NextResponse.json({ error: "Forbidden: Store access denied" }, { status: 403 });
        }
      }
    }

    const userId = requestedUserId || context.user!.id;
    if (!userId) {
      return NextResponse.json({ error: "User ID is required" }, { status: 400 });
    }

    try {
      const cacheKey = buildTenantCacheKey(`${company.id}:${userId}`, "student-v2", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

      let student = await prisma.student.findFirst({
        where: {
          userId,
          companyId: company.id,
        },
        include: {
          user: { select: { name: true, email: true } },
          StudentAcademicLevel: {
            include: {
              academicLevel: true,
              classRoom: true,
            },
            orderBy: { assignedAt: "desc" },
            take: 1,
          },
          Grade: {
            include: { course: true },
            orderBy: { createdAt: "desc" },
            take: 8,
          },
          enrolledCourses: {
            include: {
              course: {
                include: {
                  assignments: {
                    where: { status: "Published", dueDate: { gte: new Date() } },
                    orderBy: { dueDate: "asc" },
                    take: 3,
                  },
                },
              },
            },
          },
        },
      });

      if (!student && company) {
        const dbUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { id: true, name: true, email: true, role: true },
        }).catch(() => null);

        if (dbUser) {
          const nameParts = (dbUser.name || "School Student").trim().split(/\s+/);
          const firstName = nameParts[0] || "School";
          const lastName = nameParts.slice(1).join(" ") || "Student";
          student = await prisma.student.findFirst({
            where: { userId: dbUser.id, companyId: company.id },
            include: {
              user: { select: { name: true, email: true } },
              StudentAcademicLevel: {
                include: { academicLevel: true, classRoom: true },
                orderBy: { assignedAt: "desc" },
                take: 1,
              },
              Grade: { include: { course: true }, orderBy: { createdAt: "desc" }, take: 8 },
              enrolledCourses: {
                include: {
                  course: {
                    include: {
                      assignments: {
                        where: { status: "Published", dueDate: { gte: new Date() } },
                        orderBy: { dueDate: "asc" },
                        take: 3,
                      },
                    },
                  },
                },
              },
            },
          });

          if (!student) {
            const canAutoCreate =
              role === "SUPER_ADMIN" ||
              (context.user as any)?.companyId === company.id ||
              (await resolveAuthorizedCompany(context.user as any, company.id)).authorized;
            if (!canAutoCreate) {
              return NextResponse.json({ error: "Forbidden: Not enrolled in this school" }, { status: 403 });
            }
            student = await prisma.student.create({
              data: {
                userId: dbUser.id,
                companyId: company.id,
                firstName,
                lastName,
                contactEmail: dbUser.email || null,
                admissionNumber: `ADM-${Date.now().toString(36).toUpperCase()}`,
                loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
              },
              include: {
                user: { select: { name: true, email: true } },
                StudentAcademicLevel: {
                  include: { academicLevel: true, classRoom: true },
                  orderBy: { assignedAt: "desc" },
                  take: 1,
                },
                Grade: { include: { course: true }, orderBy: { createdAt: "desc" }, take: 8 },
                enrolledCourses: {
                  include: {
                    course: {
                      include: {
                        assignments: {
                          where: { status: "Published", dueDate: { gte: new Date() } },
                          orderBy: { dueDate: "asc" },
                          take: 3,
                        },
                      },
                    },
                  },
                },
              },
            });
          }
        }
      }

      if (!student) {
        return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
      }

      const companyId = company?.id || student.companyId;
      const currentLevelEntry = student.StudentAcademicLevel[0] || null;
      const classroomId = currentLevelEntry?.classRoomId || null;
      const academicLevelId = currentLevelEntry?.academicLevelId || null;

      // Classroom-assigned courses (or fallback to CourseEnrollment)
      const classroomCourses = classroomId
        ? await prisma.courseEducatorAssignment.findMany({
          where: { classRoomId: classroomId },
          include: {
            course: {
              include: {
                assignments: {
                  where: { status: "Published", dueDate: { gte: new Date() } },
                  orderBy: { dueDate: "asc" },
                  take: 4,
                },
              },
            },
            educator: { include: { user: { select: { name: true } } } },
          },
        })
        : [];

      const courseIds = Array.from(
        new Set([
          ...classroomCourses.map((c) => c.courseId),
          ...student.enrolledCourses.map((e) => e.courseId),
        ])
      );

      const [
        timetable,
        announcements,
        attendanceRecords,
        upcomingExams,
        recentSubmissions,
        activeTerm,
        companionMemory,
      ] = await Promise.all([
        classroomId && companyId
          ? prisma.classSchedule.findMany({
            where: { classroomId, companyId },
            include: { course: true, classroom: true },
            orderBy: { startTime: "asc" },
          })
          : Promise.resolve([]),
        companyId
          ? prisma.announcement.findMany({
            where: {
              companyId,
              status: "PUBLISHED",
              OR: [
                { audience: "ALL" },
                { audience: "STUDENT" },
                { audience: "STUDENT", targetStudentIds: { has: student.id } },
                ...(academicLevelId
                  ? [{ audience: "ACADEMIC_LEVEL" as const, targetAcademicLevelIds: { has: academicLevelId } }]
                  : []),
              ],
            },
            orderBy: { createdAt: "desc" },
            take: 5,
          })
          : Promise.resolve([]),
        prisma.attendanceRecord.findMany({
          where: { studentId: student.id },
          orderBy: { date: "desc" },
          take: 40,
          select: { status: true },
        }),
        companyId && (courseIds.length > 0 || academicLevelId)
          ? prisma.exam.findMany({
            where: {
              companyId,
              isPublished: true,
              date: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
              OR: [
                ...(courseIds.length > 0 ? [{ courseId: { in: courseIds } }] : []),
                ...(academicLevelId ? [{ academicLevelId }] : []),
              ],
            },
            include: { course: { select: { title: true } } },
            orderBy: { date: "asc" },
            take: 4,
          })
          : Promise.resolve([]),
        prisma.assignmentSubmission.findMany({
          where: {
            studentId: student.id,
            OR: [{ comments: { not: null } }, { grade: { not: null } }],
          },
          include: {
            assignment: {
              select: { title: true, maxGrade: true, course: { select: { title: true } } },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 4,
        }),
        companyId
          ? prisma.term.findFirst({
            where: { companyId, isActive: true },
            include: { academicYear: { select: { name: true } } },
          })
          : Promise.resolve(null),
        companyId
          ? prisma.aIAgentMemory.findFirst({
            where: {
              companyId,
              scope: "CONVERSATION",
              key: `student_companion_profile:${student.id}`,
            },
            select: { metadata: true },
          }).catch(() => null)
          : Promise.resolve(null),
      ]);

      // Attendance calculation
      const totalAtt = attendanceRecords.length;
      const presentAtt = attendanceRecords.filter(
        (a) => a.status === "PRESENT" || a.status === "TARDY"
      ).length;
      const attendanceRate = totalAtt > 0 ? `${Math.round((presentAtt / totalAtt) * 100)}%` : "100%";

      // CBC Standing
      const avgScore =
        student.Grade.length > 0
          ? student.Grade.reduce(
            (acc, curr) => acc + (Number(curr.score ?? curr.gradeValue) || 0),
            0
          ) / student.Grade.length
          : null;
      const cbc = avgScore !== null ? scoreToCbcRating(avgScore) : { code: "ME", descriptor: "Meeting Expectation" };

      // Merge classroom courses + enrolled courses uniquely
      const courseMap = new Map<
        string,
        { id: string; name: string; teacher: string; schedule: string; currentGrade: string; progress?: number }
      >();
      for (const cc of classroomCourses) {
        const latestGrade = student.Grade.find((g) => g.courseId === cc.course.id);
        courseMap.set(cc.course.id, {
          id: cc.course.id,
          name: cc.course.title,
          teacher: cc.educator?.user?.name || "Class Teacher",
          schedule: "Classroom Session",
          currentGrade: latestGrade ? `${latestGrade.score ?? latestGrade.gradeValue ?? 0}%` : cbc.code,
        });
      }
      for (const ec of student.enrolledCourses) {
        if (!courseMap.has(ec.course.id)) {
          courseMap.set(ec.course.id, {
            id: ec.course.id,
            name: ec.course.title,
            teacher: "Course Instructor",
            schedule: "Enrolled Subject",
            currentGrade: `${ec.progress ?? 0}%`,
            progress: ec.progress ?? 0,
          });
        }
      }

      const upcomingAssignmentsRaw = [
        ...classroomCourses.flatMap((cc) =>
          cc.course.assignments.map((a) => ({
            id: a.id,
            title: a.title,
            class: cc.course.title,
            rawDate: a.dueDate,
            dueDate: a.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            status: "Pending",
          }))
        ),
        ...student.enrolledCourses.flatMap((ec) =>
          ec.course.assignments.map((a) => ({
            id: a.id,
            title: a.title,
            class: ec.course.title,
            rawDate: a.dueDate,
            dueDate: a.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            status: "Pending",
          }))
        ),
      ];

      const seenAssign = new Set<string>();
      const upcomingAssignments = upcomingAssignmentsRaw
        .filter((a) => {
          if (seenAssign.has(a.id)) return false;
          seenAssign.add(a.id);
          return true;
        })
        .sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime())
        .slice(0, 5)
        .map(({ rawDate, ...rest }) => rest);

      // Next upcoming lesson
      const todayDayNames = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
      const todayDay = todayDayNames[new Date().getDay()];
      const todaySlots = timetable.filter(
        (s) => String(s.dayOfWeek || "").toUpperCase() === todayDay
      );
      const activeDaySlots = todaySlots.length > 0 ? todaySlots : timetable;
      const nextSlot = activeDaySlots[0] || null;

      const mem: any = companionMemory?.metadata || {};
      const xp = typeof mem.xp === "number" ? mem.xp : 0;
      const level = typeof mem.level === "number" ? mem.level : Math.max(1, Math.floor(xp / 100) + 1);
      const badges = badgeNames(mem.badges);

      const responseData = {
        studentId: student.id,
        admissionNumber: student.admissionNumber,
        loginCode: student.loginCode,
        studentName: `${student.firstName} ${student.lastName}`.trim(),
        studentGradeLevel: currentLevelEntry
          ? `${currentLevelEntry.classRoom?.name || "Class"} · ${currentLevelEntry.academicLevel?.name || ""}`
          : student.currentClass || "Enrolled Student",
        academicTermLabel: activeTerm
          ? `${activeTerm.academicYear?.name || ""} · ${activeTerm.name}`
          : undefined,
        studentStats: [
          {
            title: "CBC Standing",
            value: cbc.code,
            description: cbc.descriptor,
            color: "bg-blue-50",
          },
          {
            title: "Assignments Due",
            value: upcomingAssignments.length.toString(),
            description: "Pending tasks",
            color: "bg-purple-50",
          },
          {
            title: "Classes Today",
            value: activeDaySlots.length.toString(),
            description: todaySlots.length > 0 ? "Scheduled today" : "Weekly sessions",
            color: "bg-yellow-50",
          },
          {
            title: "Attendance",
            value: attendanceRate,
            description: totalAtt > 0 ? `${totalAtt} recorded days` : "Current term",
            color: "bg-green-50",
          },
        ],
        nextLesson: nextSlot
          ? {
            courseId: nextSlot.courseId,
            title: nextSlot.course.title,
            topic: nextSlot.topic || "Classroom Lesson",
            time: new Date(nextSlot.startTime).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            location: nextSlot.classroom?.name || "Assigned Room",
            dayOfWeek: String(nextSlot.dayOfWeek || todayDay),
          }
          : null,
        upcomingAssignments,
        upcomingExams: upcomingExams.map((ex) => ({
          id: ex.id,
          title: ex.title,
          subject: ex.course?.title || "General",
          date: ex.date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          durationMinutes: ex.durationMinutes || 60,
        })),
        myCourses: Array.from(courseMap.values()),
        recentGrades: student.Grade.slice(0, 5).map((g) => ({
          id: g.id,
          assignment: g.course.title + " Assessment",
          subject: g.course.title,
          grade: `${g.score ?? g.gradeValue ?? 0}%`,
          date: g.createdAt?.toLocaleDateString("en-US", { month: "short", day: "numeric" }) || "",
        })),
        teacherFeedback: recentSubmissions.map((sub) => ({
          id: sub.id,
          assignmentTitle: sub.assignment.title,
          subject: sub.assignment.course.title,
          grade: sub.grade !== null ? `${sub.grade}/${sub.assignment.maxGrade || 100}` : "Graded",
          feedback: sub.comments || "Work reviewed by your teacher.",
        })),
        personalTimetable: activeDaySlots.slice(0, 6).map((slot) => ({
          time: new Date(slot.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          event: slot.course.title,
          location: slot.classroom?.name || "Room assigned",
        })),
        studentAnnouncements: announcements.map((ann) => ({
          id: ann.id,
          text: ann.title,
          type: ann.type === "ALERT" ? ("warning" as const) : ("info" as const),
        })),
        learningAchievements: {
          xp,
          level,
          badges,
          completedGradesCount: student.Grade.length,
        },
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch { }

      return formatResponse(true, responseData, "Student dashboard data fetched successfully", 200);
    } catch (error) {
      console.error("Student Dashboard Error:", error);
      return formatResponse(false, { error: "Internal Server Error" }, "Failed to fetch student dashboard data", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
