import prisma from "@/server/db/prismadb";
import { getBatchLessonAuthoredActivities } from "@/lib/learning-engine/lessonActivitiesStore";
import { isUnset } from "@/lib/isUnset";
import { courseAccess, courseScope, dripDaysOf, isActiveEnrolment, visibleModules, LmsError } from "./access";
import type { AuthorizationContext } from "@/lib/rbac";

export async function getOnlineLearnerDashboardData(companyId: string, userId: string) {
  const [enrollments, certificates, progressRecords, publishedCourses] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { companyId, userId, status: { in: ["ENROLLED", "IN_PROGRESS", "COMPLETED"] } },
      include: {
        course: {
          include: {
            modules: {
              orderBy: { order: "asc" },
              include: {
                lessons: { orderBy: { order: "asc" }, select: { id: true, title: true, duration: true, isPublished: true } },
              },
            },
            CourseEducatorAssignment: {
              include: { educator: { include: { user: { select: { name: true } } } } },
              take: 1,
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.courseCertificate.findMany({
      where: { companyId, userId, AND: isUnset("revokedAt") },
      orderBy: { issuedAt: "desc" },
    }),
    prisma.userProgress.findMany({
      where: { companyId, userId },
      orderBy: { lastAccessed: "desc" },
      include: {
        lesson: {
          select: {
            id: true,
            title: true,
            module: { select: { courseId: true, title: true } },
          },
        },
      },
    }),
    prisma.course.findMany({
      where: { companyId, status: "PUBLISHED" },
      include: {
        modules: {
          include: { lessons: { select: { id: true } } },
        },
        CourseEducatorAssignment: {
          include: { educator: { include: { user: { select: { name: true } } } } },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
      take: 24,
    }),
  ]);

  const enrolledCourseIds = new Set(enrollments.map((e) => e.courseId));
  const lastProgress = progressRecords[0] || null;

  const enrolledCourses = enrollments.map((e) => {
    const totalLessons = visibleModules(e.course.modules).reduce((sum, m) => sum + m.lessons.length, 0);
    return {
      enrollmentId: e.id,
      courseId: e.courseId,
      title: e.course.title,
      description: e.course.description || "",
      imageUrl: e.course.imageUrl || null,
      instructor: e.course.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Course Instructor",
      progress: e.progress ?? 0,
      lessonsCompleted: e.lessonsCompleted ?? 0,
      totalLessons,
      status: e.status,
      enrolledAt: e.enrolledAt.toISOString(),
    };
  });

  const resumeTarget = lastProgress?.lesson?.module?.courseId && enrolledCourseIds.has(lastProgress.lesson.module.courseId)
    ? {
        courseId: lastProgress.lesson.module.courseId,
        lessonId: lastProgress.lessonId,
        lessonTitle: lastProgress.lesson.title,
        moduleTitle: lastProgress.lesson.module.title,
        courseTitle:
          enrolledCourses.find((c) => c.courseId === lastProgress.lesson.module.courseId)?.title ||
          "Continue Course",
        lastAccessed: lastProgress.lastAccessed.toISOString(),
      }
    : enrolledCourses[0]
    ? {
        courseId: enrolledCourses[0].courseId,
        lessonId: null,
        lessonTitle: "Start First Lesson",
        moduleTitle: "Course Overview",
        courseTitle: enrolledCourses[0].title,
        lastAccessed: enrolledCourses[0].enrolledAt,
      }
    : null;

  const catalogCourses = publishedCourses
    .filter((c) => !enrolledCourseIds.has(c.id))
    .map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description || "",
      price: c.price ?? 0,
      imageUrl: c.imageUrl || null,
      instructor: c.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Course Instructor",
      totalModules: c.modules.length,
      totalLessons: c.modules.reduce((sum, m) => sum + m.lessons.length, 0),
    }));

  return {
    stats: {
      enrolledCount: enrolledCourses.length,
      completedCount: enrolledCourses.filter((c) => c.status === "COMPLETED" || c.progress >= 100).length,
      certificatesCount: certificates.length,
      averageProgress:
        enrolledCourses.length > 0
          ? Math.round(enrolledCourses.reduce((acc, c) => acc + c.progress, 0) / enrolledCourses.length)
          : 0,
    },
    resumeTarget,
    enrolledCourses,
    certificates: certificates.map((cert) => ({
      id: cert.id,
      certificateNo: cert.certificateNo,
      courseId: cert.courseId,
      courseTitle: cert.courseTitle,
      recipientName: cert.recipientName,
      issuedAt: cert.issuedAt.toISOString(),
    })),
    catalogCourses,
  };
}

export async function getOnlineInstructorDashboardData(companyId: string, userId: string, auth?: AuthorizationContext | null) {
  const educator = await prisma.educator.findFirst({
    where: { userId, companyId },
    include: { user: { select: { name: true } } },
  });

  const courses = await prisma.course.findMany({
    where: {
      companyId,
      // Without their rights to hand, assume the narrowest: courses they teach or nobody teaches.
      ...(auth ? await courseScope(auth, companyId) : { CourseEducatorAssignment: { some: { educatorId: educator?.id || "000000000000000000000000" } } }),
    },
    include: {
      modules: {
        include: { lessons: { select: { id: true } } },
      },
      enrollments: {
        select: { id: true, progress: true, status: true },
      },
      assignments: {
        select: {
          id: true,
          _count: { select: { submissions: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const courseIds = courses.map((c) => c.id);
  const pendingSubmissions =
    courseIds.length > 0
      ? await prisma.assignmentSubmission.count({
          where: {
            courseId: { in: courseIds },
            AND: isUnset("grade"),
          },
        })
      : 0;

  const courseRows = courses.map((c) => {
    const enrolments = c.enrollments.length;
    const avgProgress =
      enrolments > 0
        ? Math.round(c.enrollments.reduce((s, e) => s + (e.progress || 0), 0) / enrolments)
        : 0;
    const completedCount = c.enrollments.filter((e) => e.status === "COMPLETED" || e.progress >= 100).length;
    return {
      id: c.id,
      title: c.title,
      status: c.status,
      price: c.price ?? 0,
      modulesCount: c.modules.length,
      lessonsCount: c.modules.reduce((s, m) => s + m.lessons.length, 0),
      enrolments,
      completedCount,
      avgProgress,
    };
  });

  const totalEnrolments = courseRows.reduce((s, c) => s + c.enrolments, 0);
  const avgCompletionRate =
    courseRows.length > 0
      ? Math.round(courseRows.reduce((s, c) => s + c.avgProgress, 0) / courseRows.length)
      : 0;

  return {
    instructorName: educator?.user?.name || "Course Instructor",
    stats: {
      publishedCourses: courseRows.filter((c) => c.status === "PUBLISHED").length,
      draftCourses: courseRows.filter((c) => c.status !== "PUBLISHED").length,
      totalEnrolments,
      avgCompletionRate,
      pendingSubmissions,
    },
    courses: courseRows,
  };
}

export async function getCoursePlayerData(companyId: string, courseId: string, user: { id: string; [key: string]: any }) {
  const userId = user.id;
  // The one place that decides who may open a course. A draft is "not found" to anyone who is not on it.
  const access = await courseAccess(user, courseId).catch((error) => {
    if (error instanceof LmsError) return null;
    throw error;
  });
  if (!access || access.course.companyId !== companyId) return null;
  const { enrollment, full: hasFullAccess } = access;
  const isStaffUser = Boolean(access.staff);

  const [course, progressRows, certificate, submissions] = await Promise.all([
    prisma.course.findFirst({
      where: { id: courseId, companyId },
      include: {
        modules: {
          orderBy: { order: "asc" },
          include: {
            lessons: { orderBy: { order: "asc" } },
          },
        },
        CourseMaterial: { orderBy: { createdAt: "desc" } },
        assignments: {
          where: { status: "Published" },
          orderBy: { dueDate: "asc" },
          select: {
            id: true,
            title: true,
            description: true,
            dueDate: true,
            maxGrade: true,
            type: true,
            courseAssignmentQuestions: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                questionText: true,
                questionType: true,
                options: true,
                points: true,
              },
            },
          },
        },
        CourseEducatorAssignment: {
          include: { educator: { include: { user: { select: { name: true } } } } },
          take: 1,
        },
      },
    }),
    prisma.userProgress.findMany({
      where: {
        companyId,
        userId,
        lesson: { module: { courseId } },
      },
      orderBy: { lastAccessed: "desc" },
    }),
    prisma.courseCertificate.findFirst({
      where: { companyId, courseId, userId, AND: isUnset("revokedAt") },
    }),
    prisma.assignmentSubmission.findMany({
      where: { courseId, student: { is: { userId } } },
      select: { assignmentId: true, grade: true, comments: true, submittedAt: true, gradedAt: true, submissionContent: true, submissionUrl: true },
    }),
  ]);

  if (!course) return null;

  const progressByLesson: Record<string, number> = {};
  for (const row of progressRows) {
    progressByLesson[row.lessonId] = row.progressPercentage;
  }

  const allLessonIds = visibleModules(course.modules, isStaffUser).flatMap((m) => m.lessons.map((l) => l.id));
  const authoredActivitiesMap = await getBatchLessonAuthoredActivities(allLessonIds).catch(() => ({} as Record<string, any[]>));

  const modules = visibleModules(course.modules, isStaffUser);
  const workByAssignment = new Map(submissions.map((s) => [s.assignmentId, s]));

  return {
    course: {
      id: course.id,
      title: course.title,
      description: course.description || "",
      instructor: course.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Course Instructor",
      hasFullAccess,
      modules: modules.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description || "",
        order: m.order,
        lessons: m.lessons.map((l) => {
          const dripDays = dripDaysOf(l.objectives);
          const unlockAt =
            dripDays > 0 && enrollment?.enrolledAt
              ? new Date(enrollment.enrolledAt.getTime() + dripDays * 86_400_000)
              : null;
          const isDripLocked =
            dripDays > 0 && !isStaffUser && (!unlockAt || Date.now() < unlockAt.getTime());
          const canViewLesson = (hasFullAccess || Boolean(l.isFreePreview)) && !isDripLocked;
          return {
            id: l.id,
            title: l.title,
            description: l.description || "",
            content: canViewLesson ? l.content || "" : "",
            videoUrl: canViewLesson ? l.videoUrl || "" : "",
            duration: l.duration ?? 10,
            order: l.order,
            isFreePreview: l.isFreePreview,
            isLocked: !canViewLesson,
            dripDays,
            dripUnlockAt: unlockAt ? unlockAt.toISOString() : null,
            progressPercentage: progressByLesson[l.id] ?? 0,
            activities: canViewLesson ? authoredActivitiesMap[l.id] || [] : [],
          };
        }),
      })),
      materials: hasFullAccess
        ? (course.CourseMaterial || []).map((mat) => ({
            id: mat.id,
            title: mat.title,
            type: mat.type,
            fileUrl: mat.fileUrl || mat.linkUrl || "",
            description: mat.description || "",
          }))
        : [],
      assignments: (hasFullAccess ? course.assignments : []).map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description || "",
        dueDate: a.dueDate.toISOString(),
        maxGrade: a.maxGrade ?? 100,
        type: a.type,
        submission: workByAssignment.has(a.id)
          ? {
              grade: workByAssignment.get(a.id)!.grade,
              graded: workByAssignment.get(a.id)!.grade != null,
              feedback: workByAssignment.get(a.id)!.comments || "",
              submittedAt: workByAssignment.get(a.id)!.submittedAt.toISOString(),
              text: a.courseAssignmentQuestions.length ? "" : workByAssignment.get(a.id)!.submissionContent || "",
              link: workByAssignment.get(a.id)!.submissionUrl || "",
            }
          : null,
        questions: a.courseAssignmentQuestions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          options: q.options || [],
          points: q.points ?? 1,
        })),
      })),
    },
    isStaff: isStaffUser,
    enrollment: enrollment && isActiveEnrolment(enrollment.status)
      ? {
          id: enrollment.id,
          progress: enrollment.progress,
          lessonsCompleted: enrollment.lessonsCompleted,
          status: enrollment.status,
        }
      : null,
    lastAccessedLessonId: progressRows[0]?.lessonId || null,
    certificate: certificate
      ? {
          id: certificate.id,
          certificateNo: certificate.certificateNo,
          issuedAt: certificate.issuedAt.toISOString(),
        }
      : null,
  };
}

export async function getCourseAnalytics(companyId: string, courseId: string) {
  const course = await prisma.course.findFirst({
    where: { id: courseId, companyId },
    include: {
      modules: {
        orderBy: { order: "asc" },
        include: {
          lessons: { orderBy: { order: "asc" }, select: { id: true, title: true } },
        },
      },
      enrollments: { select: { id: true, progress: true, status: true } },
    },
  });

  if (!course) return null;

  const totalEnrolments = course.enrollments.length;
  const completedCount = course.enrollments.filter(
    (e) => e.status === "COMPLETED" || e.progress >= 100
  ).length;
  const avgProgress =
    totalEnrolments > 0
      ? Math.round(course.enrollments.reduce((s, e) => s + (e.progress || 0), 0) / totalEnrolments)
      : 0;

  const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const completedByLesson =
    lessonIds.length > 0
      ? await prisma.userProgress.groupBy({
          by: ["lessonId"],
          where: {
            companyId,
            lessonId: { in: lessonIds },
            progressPercentage: { gte: 100 },
          },
          _count: { lessonId: true },
        })
      : [];

  const countMap = new Map(completedByLesson.map((r) => [r.lessonId, r._count.lessonId]));

  const funnel = course.modules.flatMap((m) =>
    m.lessons.map((l) => {
      const completed = countMap.get(l.id) ?? 0;
      return {
        lessonId: l.id,
        lessonTitle: l.title,
        moduleTitle: m.title,
        completedCount: completed,
        completionRate: totalEnrolments > 0 ? Math.min(100, Math.round((completed / totalEnrolments) * 100)) : 0,
      };
    })
  );

  return {
    courseId: course.id,
    courseTitle: course.title,
    totalEnrolments,
    completedCount,
    avgProgress,
    funnel,
  };
}
