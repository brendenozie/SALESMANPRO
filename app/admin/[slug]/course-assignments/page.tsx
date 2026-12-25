import React from "react";
import prisma from "@/server/db/prismadb";
import CourseAssignmentsClient, { CourseAssignmentType, CourseOption, AcademicLevelOption } from "./CourseAssignmentsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import AssessmentsClient from "@/components/admin/courses/AssessmentsClient";
import { hasAnyPermission } from "@/lib/rbac";
import { courseScope, LMS_MANAGE } from "@/lib/lms/access";
import { ASSESSMENT_INCLUDE, presentAssessment } from "@/lib/lms/assessments";
import { isCourseBusiness } from "@/lib/lms/courseBusiness";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function GlobalCourseAssignmentsManagementPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  const auth = await requireAdminPage(company, "course-assignments");

  const companyId = company.id;

  // Online academies write quizzes and mark work here. Schools keep their own screen below.
  if (isCourseBusiness(company)) {
    const mine = { AND: [{ companyId }, await courseScope(auth, company.id)] };
    const [courses, rows] = await Promise.all([
      prisma.course.findMany({ where: mine, select: { id: true, title: true }, orderBy: { title: "asc" } }),
      prisma.courseAssignment.findMany({ where: { course: { is: mine } }, include: ASSESSMENT_INCLUDE, orderBy: { createdAt: "desc" }, take: 500 }),
    ]);
    return <AssessmentsClient companyId={companyId} courses={courses} initial={rows.map(presentAssessment)} canEdit={auth.isSuperAdmin || auth.isCompanyOwner || hasAnyPermission(auth, LMS_MANAGE)} />;
  }

  const [assignmentsRaw, coursesRaw, levelsRaw] = await Promise.all([
    prisma.courseAssignment.findMany({
      where: { course: { companyId } },
      include: {
        course: {
          include: {
            CourseEducatorAssignment: {
              include: { educator: { include: { user: { select: { name: true } } } } },
              take: 1,
            },
            academicLevels: {
              include: { academicLevel: { select: { id: true, name: true } } },
            },
          },
        },
        _count: { select: { submissions: true } },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.course.findMany({
      where: { companyId },
      include: {
        CourseEducatorAssignment: {
          include: { educator: { include: { user: { select: { name: true } } } } },
          take: 1,
        },
        academicLevels: {
          include: { academicLevel: { select: { id: true, name: true } } },
        },
      },
      orderBy: { title: "asc" },
    }),
    prisma.academicLevel.findMany({
      where: { companyId },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, sortOrder: true },
    }),
  ]);

  const initialAssignments: CourseAssignmentType[] = assignmentsRaw.map((a) => ({
    id: a.id,
    courseId: a.courseId,
    courseTitle: a.course?.title || "Course",
    courseInstructorName: a.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Instructor",
    courseAcademicLevels: (a.course?.academicLevels || []).map((al) => ({
      id: al.academicLevel.id,
      name: al.academicLevel.name,
    })),
    title: a.title,
    description: a.description || "",
    dueDate: a.dueDate,
    maxGrade: a.maxGrade ?? 100,
    assignedAt: a.createdAt || new Date(),
    updatedAt: a.updatedAt || a.createdAt || new Date(),
    totalSubmissions: a._count?.submissions ?? 0,
  }));

  const allCourses: CourseOption[] = coursesRaw.map((c) => ({
    id: c.id,
    title: c.title,
    instructorName: c.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Instructor",
    academicLevels: (c.academicLevels || []).map((al) => ({
      id: al.academicLevel.id,
      name: al.academicLevel.name,
    })),
  }));

  const allAcademicLevels: AcademicLevelOption[] = levelsRaw.map((l) => ({
    id: l.id,
    name: l.name,
    sortOrder: l.sortOrder ?? 0,
  }));

  return (
    <CourseAssignmentsClient
      initialAssignments={initialAssignments}
      allCourses={allCourses}
      allAcademicLevels={allAcademicLevels}
      companyId={companyId}
      apiBaseUrl={apiBaseUrl}
    />
  );
}
