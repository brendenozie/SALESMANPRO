import prisma from "@/server/db/prismadb";

export async function getOnlineLearnerDashboardData(companyId: string, userId: string) {
  const [enrollments, certificates, progressRecords, publishedCourses] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { companyId, userId },
      include: {
        course: {
          include: {
            modules: {
              orderBy: { order: "asc" },
              include: {
                lessons: { orderBy: { order: "asc" }, select: { id: true, title: true, duration: true } },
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
      where: { companyId, userId, revokedAt: null },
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
    const totalLessons = e.course.modules.reduce((sum, m) => sum + m.lessons.length, 0);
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

  const resumeTarget = lastProgress?.lesson?.module?.courseId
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

export async function getOnlineInstructorDashboardData(companyId: string, userId: string) {
  const educator = await prisma.educator.findFirst({
    where: { userId, companyId },
    include: { user: { select: { name: true } } },
  });

  const courses = await prisma.course.findMany({
    where: {
      companyId,
      ...(educator
        ? {
            OR: [
              { CourseEducatorAssignment: { some: { educatorId: educator.id } } },
              { CourseEducatorAssignment: { none: {} } },
            ],
          }
        : {}),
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
            grade: null,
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

export async function getCoursePlayerData(companyId: string, courseId: string, userId: string) {
  const [course, enrollment, progressRows, certificate] = await Promise.all([
    prisma.course.findFirst({
      where: { id: courseId, companyId },
      include: {
        modules: {
          orderBy: { order: "asc" },
          include: {
            lessons: { orderBy: { order: "asc" } },
          },
        },
        materials: { orderBy: { createdAt: "desc" } },
        assignments: {
          where: { status: "Published" },
          orderBy: { dueDate: "asc" },
          select: { id: true, title: true, description: true, dueDate: true, maxGrade: true },
        },
        CourseEducatorAssignment: {
          include: { educator: { include: { user: { select: { name: true } } } } },
          take: 1,
        },
      },
    }),
    prisma.courseEnrollment.findFirst({
      where: { companyId, courseId, userId },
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
      where: { companyId, courseId, userId, revokedAt: null },
    }),
  ]);

  if (!course) return null;

  const progressByLesson: Record<string, number> = {};
  for (const row of progressRows) {
    progressByLesson[row.lessonId] = row.progressPercentage;
  }

  return {
    course: {
      id: course.id,
      title: course.title,
      description: course.description || "",
      instructor: course.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Course Instructor",
      modules: course.modules.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description || "",
        order: m.order,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          description: l.description || "",
          content: l.content || "",
          videoUrl: l.videoUrl || "",
          duration: l.duration ?? 10,
          order: l.order,
          isFreePreview: l.isFreePreview,
          progressPercentage: progressByLesson[l.id] ?? 0,
        })),
      })),
      materials: course.materials.map((mat) => ({
        id: mat.id,
        title: mat.title,
        type: mat.type,
        fileUrl: mat.fileUrl,
        description: mat.description || "",
      })),
      assignments: course.assignments.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description || "",
        dueDate: a.dueDate.toISOString(),
        maxGrade: a.maxGrade ?? 100,
      })),
    },
    enrollment: enrollment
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
