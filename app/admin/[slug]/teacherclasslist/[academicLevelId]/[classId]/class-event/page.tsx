// app/admin/[slug]/events/page.tsx
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { notFound } from "next/navigation";
import React from "react";
import AddClassEventPage, { OrganizerOption } from "./AddClassEventPage";
import { serverFetchJson } from "@/lib/api/serverFetch";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from '@/lib/company-fetcher';


interface PageProps {
  params: Promise<{
    slug: string;
    academicLevelId: string; // The ID of the academic level
    classId: string; // The ID of the academic level/class
  }>;
}

// --- Helper function to generate sample data (for fallback) ---
// (Keep this function as is, it's good for development/fallback)
export default async function EventsManagerPage({ params }: PageProps) {

  const { slug, academicLevelId, classId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "teacherclasslist/[academicLevelId]/[classId]/class-event");
  // get teacherId from session
  const session = await getAuthSession();

// 1. Safely resolve the exact same identifier used in AdminStoreLayout
    // const identifier = slug || session?.user?.id || '';
  
    // // 2. Retrieve the memoized company data (no extra DB cost)
    // const company = await findCompanyCached(identifier, "page");
  
    // if (!company) {
    //   return <div>Company not found</div>;
    // }
  
    // // Use the actual database ID for your API calls, ensuring consistency
    // const companyId = company.id;

  const educatorId = session?.user?.id;
  if (!educatorId) {
    throw new Error("User not authenticated");
  }

  // console.log(`Educator ID (teacherId): ${educatorId}`);
  // console.log(`Academic Level ID (classId): ${academicLevelId}`);
  // console.log(`Class ID (classId): ${classId}`);
  const teacherId = educatorId; // For clarity in this context

  const q = `teacherId=${encodeURIComponent(teacherId)}`;
  const level = encodeURIComponent(academicLevelId);
  const list = async (path: string) => {
    const res = await serverFetchJson<any>(`/api/teacher/${path}`);
    return Array.isArray(res.data) ? res.data : [];
  };
  const [events, levels, courses, educators, students, departments, parents] = await Promise.all([
    list(`class-events?academicLevelId=${level}&${q}`),
    serverFetchJson<any>(`/api/teacher/academic-levels?${q}`).then((r) => r.data?.assignedAcademicLevels || []),
    list(`class-subjects?academicLevelId=${level}&${q}`),
    list(`class-educators?academicLevelId=${level}&${q}`),
    list(`academic-levels/${level}/students?${q}`),
    list(`class-departments?${q}`),
    list(`class-parents?${q}`),
  ]);
  const me: OrganizerOption = { id: teacherId, name: session?.user?.name || "You", email: session?.user?.email || "" };


  return (
    <AddClassEventPage
      initialEvents={events}
      allAcademicLevels={levels}
      allCourses={courses}
      allEducators={educators}
      allStudents={students}
      allDepartments={departments}
      allParents={parents}
      allOrganizers={[me]}
      teacherId={teacherId}
      classId={academicLevelId} // Renamed for clarity, still refers to academicLevelId
      companyId={company.id}
    />
  );
}
