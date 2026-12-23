import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/** The signed-in person's own courses. Ids in the address are ignored. */
export const GET = withApiHandler(async (_req, context) => {
  try {
    const userId = context.user!.id;

    const courseInclude = {
      CourseEducatorAssignment: {
        include: {
          educator: {
            include: {
              user: { select: { name: true } },
            },
          },
        },
      },
      modules: {
        include: {
          lessons: true,
        },
      },
    };

    const courseMap = new Map<string, any>();

    const [consumers, students] = await Promise.all([
      prisma.consumer.findMany({ where: { userId }, take: 50, select: { id: true } }),
      prisma.student.findMany({ where: { userId }, take: 50, select: { id: true } }),
    ]);
    const effectiveConsumerIds = consumers.map((c) => c.id);
    const studentIds = students.map((s) => s.id);

    // 1. Courses bought as a fitness entitlement
    if (effectiveConsumerIds.length > 0) {
      const entitlements = await prisma.fitnessEntitlement.findMany({
        where: {
          consumerId: { in: effectiveConsumerIds },
          targetType: "COURSE",
          status: "ACTIVE",
        },
        take: 100,
      });

      const courseIds = entitlements.map((e) => e.targetId);
      if (courseIds.length > 0) {
        const entitledCourses = await prisma.course.findMany({
          where: { id: { in: courseIds } },
          take: 100,
          include: courseInclude,
        });

        for (const course of entitledCourses) {
          const totalModules = course.modules?.length || 0;
          const totalLessons = course.modules?.reduce((acc, mod) => acc + (mod.lessons?.length || 0), 0) || 0;
          const totalDuration = course.modules?.reduce(
            (acc, mod) => acc + (mod.lessons?.reduce((lAcc, les) => lAcc + (les.duration || 0), 0) || 0),
            0,
          ) || 0;
          const instructor = course.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Fitness Coach";

          courseMap.set(course.id, {
            id: course.id,
            title: course.title,
            description: course.description,
            imageUrl: course.imageUrl,
            price: course.price,
            companyId: course.companyId,
            slug: "fitness",
            progress: 0,
            lessonsCompleted: 0,
            instructor,
            stats: {
              totalModules,
              totalLessons,
              durationHrs: Math.floor(totalDuration / 60) || 1,
            },
          });
        }
      }
    }

    // 2. Courses they are enrolled in
    const enrollmentOrConditions: any[] = [{ userId }];
    if (studentIds.length > 0) enrollmentOrConditions.push({ studentId: { in: studentIds } });
    if (effectiveConsumerIds.length > 0) {
      enrollmentOrConditions.push({ consumerId: { in: effectiveConsumerIds } });
    }

    if (enrollmentOrConditions.length > 0) {
      const enrollments = await prisma.courseEnrollment.findMany({
        where: { OR: enrollmentOrConditions },
        take: 100,
        include: { course: { include: courseInclude } },
        orderBy: { updatedAt: "desc" },
      });

      for (const enrollment of enrollments) {
        if (!enrollment.course) continue;
        const course = enrollment.course;
        const totalModules = course.modules?.length || 0;
        const totalLessons = course.modules?.reduce((acc, mod) => acc + (mod.lessons?.length || 0), 0) || 0;
        const totalDuration = course.modules?.reduce(
          (acc, mod) => acc + (mod.lessons?.reduce((lAcc, les) => lAcc + (les.duration || 0), 0) || 0),
          0,
        ) || 0;
        const instructor = course.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Elite Coach";

        courseMap.set(course.id, {
          id: course.id,
          title: course.title,
          description: course.description,
          imageUrl: course.imageUrl,
          price: course.price,
          companyId: course.companyId,
          slug: "fitness",
          progress: enrollment.progress || 0,
          lessonsCompleted: enrollment.lessonsCompleted || 0,
          instructor,
          stats: {
            totalModules,
            totalLessons,
            durationHrs: Math.floor(totalDuration / 60) || 1,
          },
        });
      }
    }

    return NextResponse.json(
      { success: true, courses: Array.from(courseMap.values()) },
      { status: 200 },
    );
  } catch (error: any) {
    console.error("Failed to query user acquired courses:", error);
    return NextResponse.json(
      { success: false, error: "Failed to query user acquired courses" },
      { status: 500 },
    );
  }
}, { requireAuth: true });
