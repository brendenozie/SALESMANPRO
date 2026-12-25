// app/admin/[slug]/class-teacher-academic-levels/page.tsx
// import { AssignedAcademicLevel, ClassTeacherAcademicLevelsPageData, ClassTeacherInfo, StudentInAcademicLevel } from "@/app/api/class-teacher-academic-levels/route";
// import { AssignedAcademicLevel, ClassTeacherAcademicLevelsPageData, ClassTeacherInfo, StudentInAcademicLevel } from "@/app/api/teacher/academic-levels/route";

import React from "react";
import ClassTeacherAcademicLevelsPage from "./TeachersClassListPage";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { serverFetchJson } from "@/lib/api/serverFetch";


interface Props {
  params: Promise<{
    slug: string; 
  }>;
}

// IMPORTANT: In a real application, the currentTeacherUserId would come from an authentication context (e.g., NextAuth.js session).
// For this example, we'll use a hardcoded mock ID.
// This ID should match a userId of an Educator in your database that is assigned to an AcademicLevel.
const MOCK_CURRENT_TEACHER_USER_ID = "USR001"; // Example: assuming USR001 is a teacher's user ID

// Local TypeScript types used by this page (define here to avoid missing-type errors)
type ThemeSettings = {
  primaryColor?: string;
  accentColor?: string;
};

interface ClassTeacherInfo {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

interface StudentInAcademicLevel {
  studentId: string;
  name: string;
  email?: string;
  parentEmail?: string;
}

interface AcademicLevelEvent {
  id: string;
  name: string;
  date?: string;
  time?: string;
}

interface AcademicLevelAnnouncement {
  id: string;
  text: string;
  type?: 'info' | 'warning' | 'error' | string;
}

export interface AssignedAcademicLevel {
  id: string;
  name: string;
  description?: string;

  classroom?: {
    id: string;
    name: string;
  } | null;

  roleInLevel?: string;
  studentsCount: number;
  students?: StudentInAcademicLevel[];

  academicLevelEvents: AcademicLevelEvent[];
  academicLevelAnnouncements: AcademicLevelAnnouncement[];
}


// export interface AssignedAcademicLevel {
//   id: string;
//   name: string;
//   description?: string;
//   roleInLevel?: string;
//   studentsCount: number;
//   students?: StudentInAcademicLevel[];
//   academicLevelEvents: AcademicLevelEvent[];
//   academicLevelAnnouncements: AcademicLevelAnnouncement[];
// }

// Define types used by the client component
// type AcademicLevelEvent = {
//   id: string;
//   name: string;
//   date: string; // ISO date string
//   time?: string;
// };

// type AcademicLevelAnnouncement = {
//   id: string;
//   text: string;
//   createdAt?: string;
// };

// interface AssignedAcademicLevel {
//   id: string;
//   name: string;
//   description?: string;
//   studentsCount: number;
//   roleInLevel?: string;
//   academicLevelEvents: AcademicLevelEvent[];
//   academicLevelAnnouncements: AcademicLevelAnnouncement[];
// }

interface ClassTeacherAcademicLevelsPageData {
  classTeacherInfo: ClassTeacherInfo;
  themeSettings?: ThemeSettings;
  assignedAcademicLevels: AssignedAcademicLevel[];
}

// --- Helper function to generate sample data (for fallback) ---
export default async function ClassTeacherAcademicLevelsPageServer({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "teacherclasslist");

  const companyId = company.id;
  const teacherId = session?.user?.id || companyId || MOCK_CURRENT_TEACHER_USER_ID;

  let pageData: ClassTeacherAcademicLevelsPageData | null = null;
  let fetchError: boolean = false;

  try {
    const res = await serverFetchJson<ClassTeacherAcademicLevelsPageData>(
      `/api/teacher/academic-levels?teacherId=${encodeURIComponent(teacherId)}`
    );

    if (res.ok && res.data) {
      pageData = res.data;
    } else {
      console.error(`[ClassTeacherAcademicLevelsPageServer] Failed to fetch data:`, res.error);
      fetchError = true;
    }
  } catch (err: any) {
    console.error("ClassTeacherAcademicLevelsPageServer-fetch error:", err.message);
    fetchError = true;
  }

  // A teacher nobody has assigned to a class yet sees an empty list, never sample classes.
  if (fetchError || !pageData || !pageData.assignedAcademicLevels) {
    pageData = { classTeacherInfo: { id: teacherId, name: session?.user?.name || "Teacher", email: session?.user?.email || undefined }, assignedAcademicLevels: [] };
  }

  const resolvedThemeSettings: { primaryColor: string; accentColor: string } = {
    primaryColor: pageData.themeSettings?.primaryColor ?? "#007bff",
    accentColor: pageData.themeSettings?.accentColor ?? "#28a745",
  };

  return (
    <ClassTeacherAcademicLevelsPage
      classTeacherInfo={pageData.classTeacherInfo}
      themeSettings={resolvedThemeSettings}
      assignedAcademicLevels={pageData.assignedAcademicLevels}
      teacherId={teacherId}
      adminSlug={slug}
    />
  );
}
