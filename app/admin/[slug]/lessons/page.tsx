// app/admin/[slug]/timetable/page.tsx

import React from "react";
import WeeklyTimetable, { TimetableEntry, CourseOption, EducatorOption, AcademicLevelOption } from "./WeeklyTimetable";
import { cookies } from "next/headers";
import { ClassroomOption } from "../teachers/page";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { serverFetchJson } from "@/lib/api/serverFetch";

interface PageProps {
  params:Promise<{ slug: string }>
}

// --- Helper function to generate sample data ---
// --- End Helper function ---


export default async function TimetableManagerPage({ params }: PageProps) {

  const { slug }  = await params;

  const cookieHeader = (await cookies()).toString();
    
    const session = await getAuthSession();
  
    // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    const identifier = slug || session?.user?.id || '';
  
    // 2. Retrieve the memoized company data (no extra DB cost)
    const company = await findCompanyCached(identifier, "page");
  
    if (!company) {
      return <div>Company not found</div>;
    }
    await requireAdminPage(company, "lessons");

    const companyId = company.id;
  
  let initialTimetable: TimetableEntry[] = [];
  let allCourses: CourseOption[] = [];
  let allEducators: EducatorOption[] = [];
  let allAcademicLevels: AcademicLevelOption[] = [];
  let allClassrooms: ClassroomOption[] = [];
  let fetchError: boolean = false;

  try {
    const [timetableRes, coursesRes, educatorsRes, levelsRes, classroomsRes] = await Promise.all([
      serverFetchJson<any[]>(`/api/admin/class-schedules?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<any[]>(`/api/admin/courses?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<any[]>(`/api/admin/educators?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<AcademicLevelOption[]>(`/api/admin/academic-levels?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<ClassroomOption[]>(`/api/admin/classrooms?companyId=${encodeURIComponent(companyId)}`)
    ]);

    if (timetableRes.success && Array.isArray(timetableRes.data)) {
      initialTimetable = timetableRes.data;
    }
    if (coursesRes.success && Array.isArray(coursesRes.data)) {
      allCourses = coursesRes.data.map((c: any) => ({
        id: c.id,
        title: c.title,
        code: c.code,
        academicLevels: c.academicLevels,
        classrooms: c.classrooms,
        educators: c.educators,
      }));
    }
    if (educatorsRes.success && Array.isArray(educatorsRes.data)) {
      allEducators = educatorsRes.data.map((e: any) => ({
        id: e.id,
        name: e.name,
        email: e.email,
      }));
    }
    if (levelsRes.success && Array.isArray(levelsRes.data)) {
      allAcademicLevels = levelsRes.data;
    }
    if (classroomsRes.success && Array.isArray(classroomsRes.data)) {
      allClassrooms = classroomsRes.data;
    }
  } catch (err: any) {
    console.error("[TimetableManagerPage] SSR fetch error:", err);
  }

  return (
    <WeeklyTimetable
      initialTimetable={initialTimetable}
      allCourses={allCourses}
      allEducators={allEducators}
      allAcademicLevels={allAcademicLevels}
      allClassrooms={allClassrooms}
      companyId={companyId}
      slug={slug}
    />
  );
}
