// app/admin/[slug]/results/page.tsx
import React from "react";
import AdminResultsOverviewPage, {
  ExamSubmissionDataForAdmin,
  ExamOption,
  StudentOption,
  CourseOption,
  EducatorOption,
} from "./AdminResultsOverviewPage";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { serverFetchJson } from "@/lib/api/serverFetch";


interface PageProps {
  params:Promise<{ slug: string }>
}

// --- Helper function to generate sample data (for fallback) ---
export default async function AdminResultsOverviewPageWrapper({ params }: PageProps) {
  const { slug }  = await params;

  let initialSubmissions: ExamSubmissionDataForAdmin[] = [];
  let allExams: ExamOption[] = [];
  let allStudents: StudentOption[] = [];
  let allCourses: CourseOption[] = [];
  let allEducators: EducatorOption[] = [];
  
  const session = await getAuthSession();

  // 1. Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || '';

  // 2. Retrieve the memoized company data (no extra DB cost)
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "results");

  // Use the actual database ID for your API calls, ensuring consistency
  const companyId = company.id;

  try {
    const [submissionsRes, examsRes, studentsRes, coursesRes, educatorsRes] = await Promise.all([
      serverFetchJson<any[]>(`/api/admin/exam-submissions?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<any[]>(`/api/admin/exams?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<any[]>(`/api/admin/students?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<any[]>(`/api/admin/courses?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<any[]>(`/api/admin/educators?companyId=${encodeURIComponent(companyId)}`),
    ]);

    if (submissionsRes.ok && Array.isArray(submissionsRes.data)) {
      initialSubmissions = submissionsRes.data as ExamSubmissionDataForAdmin[];
    }

    if (examsRes.ok && Array.isArray(examsRes.data)) {
      allExams = examsRes.data.map((e: any) => ({
        id: e.id,
        title: e.title,
        courseId: e.courseId,
        createdByEducatorId: e.createdByEducatorId,
        type: e.type,
      }));
    }

    if (studentsRes.ok && Array.isArray(studentsRes.data)) {
      allStudents = studentsRes.data.map((s: any) => ({
        id: s.id,
        name: s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.user?.name || 'Student',
        email: s.email || s.user?.email || '',
        academicLevel: s.academicLevel,
      }));
    }

    if (coursesRes.ok && Array.isArray(coursesRes.data)) {
      allCourses = coursesRes.data.map((c: any) => ({
        id: c.id,
        title: c.title,
      }));
    }

    if (educatorsRes.ok && Array.isArray(educatorsRes.data)) {
      allEducators = educatorsRes.data.map((e: any) => ({
        id: e.id,
        name: e.name || e.user?.name || 'Instructor',
        email: e.email || e.user?.email || '',
      }));
    }
  } catch (err: any) {
    console.error("[AdminResultsOverviewPageWrapper] Error fetching initial data →", err.message);
  }

  return (
    <AdminResultsOverviewPage
      initialSubmissions={initialSubmissions}
      allExams={allExams}
      allStudents={allStudents}
      allCourses={allCourses}
      allEducators={allEducators}
      companyId={companyId}
    />
  );
}
