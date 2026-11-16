import React from "react";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import StudentExamsPage, { RealStudentExamItem } from "./StudentExamsPage";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function StudentExamsServerPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const userId = (session?.user as any)?.id as string | undefined;

  if (!userId) {
    return (
      <div className="p-8 text-center text-slate-600 dark:text-slate-300">
        Please sign in to view your examinations.
      </div>
    );
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        School not found.
      </div>
    );
  }

  const student = await prisma.student.findFirst({
    where: { userId, companyId: company.id },
    include: {
      StudentAcademicLevel: {
        orderBy: { assignedAt: "desc" },
        take: 1,
        include: { academicLevel: true, classRoom: true },
      },
      enrolledCourses: { select: { courseId: true } },
    },
  });

  if (!student) {
    return (
      <StudentExamsPage
        slug={slug}
        studentName={session?.user?.name || "Student"}
        gradeLevel="Enrolled"
        exams={[]}
      />
    );
  }

  const levelEntry = student.StudentAcademicLevel[0];
  const classroomId = levelEntry?.classRoomId;
  const academicLevelId = levelEntry?.academicLevelId;

  const classroomCourses = classroomId
    ? await prisma.courseEducatorAssignment.findMany({
        where: { classRoomId: classroomId },
        select: { courseId: true },
      })
    : [];

  const courseIds = Array.from(
    new Set([
      ...classroomCourses.map((c) => c.courseId),
      ...student.enrolledCourses.map((e) => e.courseId),
    ])
  );

  const exams =
    courseIds.length > 0 || academicLevelId
      ? await prisma.exam.findMany({
          where: {
            companyId: company.id,
            status: { in: ["PUBLISHED", "SCHEDULED", "ACTIVE", "COMPLETED", "Published", "Completed"] },
            OR: [
              ...(courseIds.length > 0 ? [{ courseId: { in: courseIds } }] : []),
              ...(academicLevelId ? [{ academicLevelId }] : []),
            ],
          },
          include: {
            course: { select: { title: true, code: true } },
            category: { select: { name: true } },
            submissions: {
              where: { studentId: student.id },
              take: 1,
            },
          },
          orderBy: { examDate: "asc" },
          take: 40,
        })
      : [];

  const now = new Date();
  const mappedExams: RealStudentExamItem[] = exams.map((ex) => {
    const sub = ex.submissions[0];
    let status: RealStudentExamItem["status"] = "Upcoming";
    if (sub) {
      status = sub.score !== null && sub.score !== undefined ? "Graded" : "Submitted";
    } else if (ex.examDate < now) {
      status = "Completed";
    }

    return {
      id: ex.id,
      title: ex.title,
      subject: ex.course?.title || "General",
      category: ex.category?.name || String(ex.examType || "Exam"),
      examDate: ex.examDate.toISOString(),
      durationMinutes: ex.durationMinutes || 60,
      maxScore: ex.maxScore || 100,
      isOnline: Boolean(ex.isOnline),
      status,
      score: sub?.score ?? null,
      feedback: sub?.feedback ?? null,
    };
  });

  const gradeLevel = levelEntry
    ? `${levelEntry.classRoom?.name || "Class"} · ${levelEntry.academicLevel?.name || ""}`
    : student.currentClass || "Enrolled";

  return (
    <StudentExamsPage
      slug={slug}
      studentName={`${student.firstName} ${student.lastName}`.trim()}
      gradeLevel={gradeLevel}
      exams={mappedExams}
    />
  );
}
