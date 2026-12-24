import React from "react";
import ExamGradesClient from "./ExamGradesClient";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";

interface PageProps {
  params: Promise<{
    slug: string; // companyId or slug
    examId: string;
  }>;
  searchParams: Promise<{
    courseId?: string;
    classroomId?: string;
    academicYearId?: string;
    termId?: string;
  }>;
}

const cleanParam = (val?: string) =>
  val && val !== "null" && val !== "undefined" ? val : undefined;

export default async function ExamGradesPage({ params, searchParams }: PageProps) {
  const { slug, examId } = await params;
  const rawSearch = await searchParams;
  const courseId = cleanParam(rawSearch?.courseId);
  const classroomId = cleanParam(rawSearch?.classroomId);
  const academicYearId = cleanParam(rawSearch?.academicYearId);
  const termId = cleanParam(rawSearch?.termId);

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "exams/[examId]/grades");

  const companyId = company.id;

  try {
    const exam = isValidObjectId(examId)
      ? await prisma.exam.findUnique({
          where: { id: examId },
          select: {
            id: true,
            title: true,
            courseId: true,
            classroomId: true,
            academicYearId: true,
            termId: true,
          },
        })
      : null;

    if (!exam) {
      return (
        <div className="p-8 text-center text-rose-600 bg-rose-50 rounded-xl border border-rose-100">
          <h2 className="text-xl font-bold">Grade Loading Error</h2>
          <p className="mt-2 text-sm">
            Could not initialize grading sheet. Please check if the exam exists.
          </p>
        </div>
      );
    }

    const effectiveClassroomId = classroomId || exam.classroomId || undefined;
    const effectiveCourseId = courseId || exam.courseId || "";
    const effectiveAcademicYearId = academicYearId || exam.academicYearId || undefined;
    const effectiveTermId = termId || exam.termId || undefined;

    let studentIds: string[] = [];

    if (effectiveClassroomId && isValidObjectId(effectiveClassroomId)) {
      const mappings = await prisma.studentAcademicLevel.findMany({
        where: { classRoomId: effectiveClassroomId },
        select: { studentId: true },
      });
      studentIds = mappings.map((m) => m.studentId);
    } else if (effectiveCourseId && isValidObjectId(effectiveCourseId)) {
      const enrollments = await prisma.studentCourse.findMany({
        where: { courseId: effectiveCourseId },
        select: { studentId: true },
      });
      studentIds = enrollments.map((e) => e.studentId);
    }

    const students = await prisma.student.findMany({
      where: studentIds.length > 0
        ? { id: { in: studentIds }, companyId }
        : { companyId },
      select: {
        id: true,
        admissionNumber: true,
        user: { select: { name: true } },
        Grade: {
          where: { examId },
          take: 1,
        },
      },
      orderBy: {
        user: { name: "asc" },
      },
    });

    const initialStudents = students.map((student) => {
      const grade = student.Grade[0];
      return {
        id: student.id,
        name: student.user?.name || "Unknown Student",
        admissionNumber: student.admissionNumber,
        currentScore: grade?.score ?? "",
        gradeId: grade?.id || undefined,
        status: 'idle' as const,
      };
    });

    return (
      <ExamGradesClient
        examId={examId}
        courseId={effectiveCourseId}
        classroomId={effectiveClassroomId}
        companyId={companyId}
        initialStudents={initialStudents}
        examTitle={exam.title || "Exam"}
        academicYearId={effectiveAcademicYearId}
        termId={effectiveTermId}
      />
    );
  } catch (err: any) {
    console.error("[ExamGradesPage] Error →", err?.message || err);

    return (
      <div className="p-8 text-center text-rose-600 bg-rose-50 rounded-xl border border-rose-100">
        <h2 className="text-xl font-bold">Grade Loading Error</h2>
        <p className="mt-2 text-sm">
          Could not initialize grading sheet. Please check if the exam exists.
        </p>
      </div>
    );
  }
}