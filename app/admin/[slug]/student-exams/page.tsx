import React from "react";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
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
  await requireAdminPage(company, "student-exams");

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
        companyId={company.id}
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
            OR: [
              ...(courseIds.length > 0 ? [{ courseId: { in: courseIds } }] : []),
              ...(academicLevelId ? [{ academicLevelId }] : []),
            ],
          },
          include: {
            course: { select: { title: true, code: true } },
            examCategory: { select: { name: true } },
            questions: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                questionText: true,
                questionType: true,
                options: true,
                points: true,
              },
            },
            submissions: {
              where: { studentId: student.id },
              take: 1,
            },
          },
          orderBy: { date: "asc" },
          take: 40,
        })
      : [];

  const now = new Date();
  const mappedExams: RealStudentExamItem[] = exams.map((ex) => {
    const sub = ex.submissions[0];
    let status: RealStudentExamItem["status"] = "Upcoming";
    if (sub) {
      status = ex.isPublished && sub.score !== null && sub.score !== undefined ? "Graded" : "Submitted";
    } else if (ex.date < now && !(ex.isOnline && ex.isPublished)) {
      status = "Completed";
    }

    return {
      id: ex.id,
      title: ex.title,
      courseId: ex.courseId || null,
      subject: ex.course?.title || "General",
      category: ex.examCategory?.name || String(ex.type || "Exam"),
      examDate: ex.date.toISOString(),
      durationMinutes: ex.durationMinutes || 60,
      maxScore: ex.totalPoints || 100,
      isOnline: Boolean(ex.isOnline),
      status,
      score: ex.isPublished ? sub?.score ?? null : null,
      feedback: ex.isPublished ? sub?.feedback ?? null : null,
      // Never the answers, and no questions before the school opens the exam.
      questions: (ex.isPublished && ex.isOnline && !sub && ex.date <= now ? ex.questions : []).map((q) => ({
        id: q.id,
        questionText: q.questionText,
        questionType: String(q.questionType || "MULTIPLE_CHOICE"),
        options: Array.isArray(q.options) ? q.options : [],
        points: q.points || 10,
      })),
    };
  });

  const gradeLevel = levelEntry
    ? `${levelEntry.classRoom?.name || "Class"} · ${levelEntry.academicLevel?.name || ""}`
    : student.currentClass || "Enrolled";

  return (
    <StudentExamsPage
      slug={slug}
      companyId={company.id}
      studentId={student.id}
      studentName={`${student.firstName} ${student.lastName}`.trim()}
      gradeLevel={gradeLevel}
      exams={mappedExams}
    />
  );
}
