import React from "react";
import AdminAnnouncementsPage, {
  AnnouncementData,
  AcademicLevelOption,
  CourseOption,
  EducatorOption,
  StudentOption,
  DepartmentOption,
  ParentOption,
  AuthorOption
} from "./AdminAnnouncementsPage";

import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { cookies } from "next/headers";
import { serverFetchJson } from "@/lib/api/serverFetch";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function AnnouncementsManagerPage({ params }: PageProps) {
  const { slug } = await params;
  const cookieHeaders = (await cookies()).toString();
  const session = await getAuthSession();

  // Safely resolve identifier used in layout
  const identifier = slug || session?.user?.id || '';

  // Retrieve memoized company details
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-500">
        Company workspace could not be identified or found.
      </div>
    );
  }
  await requireAdminPage(company, "schoolAnnouncements");

  const companyId = company.id;

  // Helper function to safely fetch API data
  const fetchData = async <T,>(endpoint: string, transform?: (data: any[]) => T[]): Promise<T[]> => {
    try {
      const res = await serverFetchJson(`/api${endpoint}?companyId=${encodeURIComponent(companyId)}`);
      if (!res.ok) {
        console.warn(`[API Fetch Warning] Failed: ${endpoint}`, res.error);
        return [];
      }
      const rawData = res.data;
      const list = Array.isArray(rawData) ? rawData : (rawData?.data || []);
      return transform ? transform(list) : (list as T[]);
    } catch (err: any) {
      console.error(`[API Fetch Error] Failed on endpoint ${endpoint}:`, err?.message || err);
      return [];
    }
  };

  // Execute fetch calls concurrently to prevent waterfalls
  const [
    initialAnnouncements,
    allAcademicLevels,
    allCourses,
    allEducators,
    allStudents,
    allDepartments,
    allParents,
    allAuthors,
  ] = await Promise.all([
    fetchData<AnnouncementData>('/admin/announcements'),
    fetchData<AcademicLevelOption>('/admin/academic-levels'),
    fetchData<CourseOption>('/admin/courses'),
    fetchData<EducatorOption>('/admin/educators', (raw) =>
      raw.map((e) => ({
        id: e.id,
        name: e.name || e.user?.name || 'Teacher',
        email: e.email || e.user?.email || 'No email attached',
      }))
    ),
    fetchData<StudentOption>('/admin/students', (raw) =>
      raw.map((s) => ({
        id: s.id,
        name: s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.user?.name || 'Student',
        email: s.email || s.user?.email || (s.admissionNumber ? `Adm: ${s.admissionNumber}` : 'Student Member'),
      }))
    ),
    fetchData<DepartmentOption>('/admin/departments'),
    fetchData<ParentOption>('/admin/parents', (raw) =>
      raw.map((p) => ({
        id: p.id,
        name: p.name || p.user?.name || 'Parent/Guardian',
        email: p.email || p.user?.email || p.phone || 'No contact recorded',
      }))
    ),
    fetchData<AuthorOption>('/admin/users', (raw) =>
      raw.map((u) => ({
        id: u.id,
        name: u.name || 'Staff User',
        email: u.email || 'System user',
      }))
    ),
  ]);

  const sessionUserAuthor: AuthorOption[] = session?.user?.id
    ? [
        {
          id: session.user.id,
          name: session.user.name ? `${session.user.name} (You)` : 'You (Current User)',
          email: session.user.email || 'Current Session',
        },
      ]
    : [];

  const combinedAuthors: AuthorOption[] = [
    ...sessionUserAuthor,
    ...allAuthors.filter((a) => a.id !== session?.user?.id),
  ];

  return (
    <AdminAnnouncementsPage
      initialAnnouncements={initialAnnouncements}
      allAcademicLevels={allAcademicLevels}
      allCourses={allCourses}
      allEducators={allEducators}
      allStudents={allStudents}
      allDepartments={allDepartments}
      allParents={allParents}
      allAuthors={combinedAuthors}
      companyId={companyId}
      currentUserId={session?.user?.id}
    />
  );
}