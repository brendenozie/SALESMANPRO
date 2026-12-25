// app/admin/[slug]/exams/[examId]/questions/page.tsx
import React from "react";
import ExamQuestionsManagerPage, { ExamDetailsForQuestions, ExamQuestionData } from "./ExamQuestionsManagerPage";
import prisma from "@/server/db/prismadb";
import { teacherReaches, teacherScope } from "@/lib/school/portalAccess";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";


interface PageProps {
  params: Promise<{
    slug: string; // companyId
    examId: string;
  }>;
}

// --- Helper function to generate sample data (for fallback) ---
export default async function ExamQuestionsPage({ params }: PageProps) {
  const { slug, examId } = await params;


       const session = await getAuthSession();
     
       // 1. Safely resolve the exact same identifier used in AdminStoreLayout
       const identifier = slug || session?.user?.id || '';
     
       // 2. Retrieve the memoized company data (no extra DB cost)
       const company = await findCompanyCached(identifier, "page");
     
       if (!company) {
         return <div>Company not found</div>;
       }
       await requireAdminPage(company, "exams/[examId]/questions");
     
       // Use the actual database ID for your API calls, ensuring consistency
       const companyId = company.id;

  let initialExamDetails: ExamDetailsForQuestions | null = null;
  let initialQuestions: ExamQuestionData[] = [];
  const exam = await prisma.exam.findFirst({
    where: { id: examId, companyId },
    select: { id: true, title: true, isOnline: true, durationMinutes: true, autoGrade: true, companyId: true, courseId: true, course: { select: { title: true } }, questions: { orderBy: { order: "asc" } } },
  });
  if (exam && (await teacherReaches(await teacherScope(session?.user, companyId), { courseId: exam.courseId }))) {
    initialExamDetails = { id: exam.id, title: exam.title, courseTitle: exam.course?.title || "", isOnline: exam.isOnline, durationMinutes: exam.durationMinutes, autoGrade: exam.autoGrade, companyId };
    initialQuestions = exam.questions.map((q) => ({ ...q, examTitle: exam.title, examCourseTitle: exam.course?.title || "", createdAt: q.createdAt?.toISOString?.() || "", updatedAt: q.updatedAt?.toISOString?.() || "" })) as any;
  }

  if (!initialExamDetails) {
    // This case should ideally be caught by fetchError and fallback, but as a safeguard
    return (
      <div className="p-8 text-center text-red-600">
        Error: Could not load exam details. Please ensure the exam ID is valid.
      </div>
    );
  }

  return (
    <ExamQuestionsManagerPage
      examDetails={initialExamDetails}
      initialQuestions={initialQuestions}
      companyId={companyId}
    />
  );
}
