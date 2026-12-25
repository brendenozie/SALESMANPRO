import React from "react";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { visibleModules } from "@/lib/lms/access";
import { getBatchLessonAuthoredActivities } from "@/lib/learning-engine/lessonActivitiesStore";
import StudentResourcesClient, {
  CourseMaterialResourceItem,
  TeacherLessonResourceItem,
} from "./StudentResourcesClient";

export const dynamic = "force-dynamic";

export default async function StudentResourcesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  const userId = (session?.user as any)?.id as string | undefined;

  if (!userId) {
    return (
      <div className="p-8 text-center text-slate-600 dark:text-slate-300">
        Authentication required to view student resources.
      </div>
    );
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-center text-slate-500">School not found.</div>;
  }
  await requireAdminPage(company, "studentresources");

  const student = await prisma.student.findFirst({
    where: { userId, companyId: company.id },
    include: {
      enrolledCourses: { select: { courseId: true } },
      StudentAcademicLevel: {
        orderBy: { assignedAt: "desc" },
        take: 1,
        include: { academicLevel: true },
      },
    },
  });

  const enrolledCourseIds = student?.enrolledCourses?.map((e) => e.courseId) || [];
  const classroomId = student?.StudentAcademicLevel?.[0]?.classRoomId;
  const gradeLevel =
    student?.StudentAcademicLevel?.[0]?.academicLevel?.name ||
    student?.currentClass ||
    "Grade 5";

  let classroomCourseIds: string[] = [];
  if (classroomId) {
    const classroomAssignments = await prisma.courseEducatorAssignment.findMany({
      where: { classRoomId: classroomId },
      select: { courseId: true },
    });
    classroomCourseIds = classroomAssignments.map((ca) => ca.courseId);
  }

  const accessibleCourseIds = Array.from(new Set([...enrolledCourseIds, ...classroomCourseIds]));

  const [materials, coursesWithLessons] = await Promise.all([
    accessibleCourseIds.length > 0
      ? prisma.courseMaterial.findMany({
        where: {
          course: { companyId: company.id },
          courseId: { in: accessibleCourseIds },
        },
        include: {
          course: { select: { title: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      })
      : Promise.resolve([]),
    accessibleCourseIds.length > 0
      ? prisma.course.findMany({
        where: { id: { in: accessibleCourseIds }, companyId: company.id },
        select: {
          id: true,
          title: true,
          modules: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              title: true,
              lessons: {
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  title: true,
                  description: true,
                  content: true,
                  videoUrl: true,
                  isPublished: true,
                  objectives: true,
                },
              },
            },
          },
        },
      })
      : Promise.resolve([]),
  ]);

  const rawLessons = coursesWithLessons.flatMap((c) =>
    visibleModules(c.modules).flatMap((m) =>
      m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        description: l.description,
        content: l.content,
        videoUrl: l.videoUrl,
        objectives: Array.isArray(l.objectives) ? l.objectives : [],
        courseId: c.id,
        courseTitle: c.title,
        moduleTitle: m.title,
      }))
    )
  );

  const authoredMap = await getBatchLessonAuthoredActivities(
    rawLessons.map((l) => l.id)
  ).catch(() => ({} as Record<string, any[]>));

  const mappedLessons: TeacherLessonResourceItem[] = rawLessons.map((l) => ({
    ...l,
    activities: authoredMap[l.id] || [],
  }));

  const mappedMaterials: CourseMaterialResourceItem[] = materials.map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description,
    type: String(m.type || "DOCUMENT"),
    fileUrl: m.fileUrl,
    linkUrl: m.linkUrl,
    courseTitle: m.course?.title || "General Resource",
  }));

  return (
    <StudentResourcesClient
      slug={slug}
      companyId={company.id}
      schoolName={company.name}
      studentId={student?.id}
      gradeLevel={gradeLevel}
      lessons={mappedLessons}
      materials={mappedMaterials}
    />
  );
}
