// app/admin/[slug]/teacher-classes/page.tsx
import React from "react";
import TeachersSubjectListPage from "./TeachersSubjectListPage";
import { cookies } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { serverFetchJson } from "@/lib/api/serverFetch";

// Define shared types for the API and client component
// In a real project, these would be in a separate `types.ts` file
// e.g., `app/types/teacher-classes.ts`
interface TeacherInfo {
  id: string;
  name: string;
  email: string;
  role: string; // e.g., "Educator"
}

interface AcademicLevelInfo {
  id: string;
  name: string;
  description: string | null;
}

interface StudentInCourse {
  studentId: string;
  name: string;
  email: string;
  parentEmail: string | null;
}

interface AssignmentSummary {
  id: string;
  title: string;
  dueDate: string; // ISO string
  status: string; // e.g., 'pending', 'completed'
}

interface ResourceSummary {
  id: string;
  name: string;
  type: string; // e.g., 'PDF', 'Video'
}

interface EventSummary {
  id: string;
  name: string;
  date: string; // ISO string
  time: string; // e.g., '3:00 PM'
}

// Represents a course assigned to a teacher
interface AcademicLevelInfo {
  id: string;
  name: string;
  description: string | null;
}

interface StudentInCourse {
  studentId: string;
  name: string;
  email: string;
  parentEmail: string | null;
}

interface AssignmentSummary {
  id: string;
  title: string;
  dueDate: string; // ISO string
  status: string; // e.g., 'pending', 'completed'
}

interface ResourceSummary {
  id: string;
  name: string;
  type: string; // e.g., 'PDF', 'Video'
}

interface EventSummary {
  id: string;
  name: string;
  date: string; // ISO string
  time: string; // e.g., '3:00 PM'
}

interface TeacherAssignedCourse {
  id: string;
  title: string;
  description: string | null;
  schedule: string;
  room: string;
  studentsEnrolled: number;
  academicLevel: AcademicLevelInfo;
  students: StudentInCourse[];
  assignments: AssignmentSummary[];
  resources: ResourceSummary[];
  events: EventSummary[];
}


interface ScheduleInfo {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  classroom: {
    id: string;
    name: string;
  } | null;
  academicLevel?: {
    id: string;
    name: string;
  } | null;
  topic?: string | null;
  meetingLink?: string | null;
}

interface TeacherAssignedCourse {
  id: string;
  title: string;
  description: string | null;
  studentsEnrolled: number;
  academicLevel: AcademicLevelInfo;
  schedules: ScheduleInfo[];
  students: StudentInCourse[];
  assignments: AssignmentSummary[];
  resources: ResourceSummary[];
  events: EventSummary[];
}

const groupByDay = (schedules: ScheduleInfo[]) => {
  return schedules.reduce<Record<string, ScheduleInfo[]>>((acc, s) => {
    if (!acc[s.day]) acc[s.day] = [];
    acc[s.day].push(s);
    return acc;
  }, {});
};



// Data structure for the entire page
interface TeacherClassesPageData {
  teacherInfo: TeacherInfo;
  themeSettings: {
    primaryColor: string;
    accentColor: string;
  };
  teacherClasses: TeacherAssignedCourse[];
}

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface Props {
  params:Promise<{ slug: string }>
}

// IMPORTANT: In a real application, the currentTeacherUserId would come from an authentication context (e.g., NextAuth.js session).
// For this example, we'll use a hardcoded mock ID.
// This ID should match a userId of an Educator in your database for real data to be fetched.
const MOCK_CURRENT_TEACHER_USER_ID = "clx023j0d00003b6033877d9c"; // Example: assuming this is a teacher's user ID

// --- Helper function to generate sample data (for fallback) ---
// This function is now less critical as we have a backend API
export default async function TeachersSubjectPage({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();
  const teacherUserId = session?.user?.id || MOCK_CURRENT_TEACHER_USER_ID;

  let pageData: TeacherClassesPageData | null = null;
  let fetchError: boolean = false;

  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "teachersubjectlist");

  try {
    const res = await serverFetchJson<TeacherClassesPageData>(
      `/api/teacher/teacher-assigned-subjects?teacherUserId=${encodeURIComponent(teacherUserId)}`
    );

    if (res.ok && res.data) {
      pageData = res.data;
    } else {
      console.error(`[TeachersClassPage] Failed to fetch teacher classes:`, res.error);
      fetchError = true;
    }
  } catch (err: any) {
    console.error("TeachersClassPage-fetch error:", err.message);
    fetchError = true;
  }

  // A teacher without subjects sees an empty list, never sample subjects.
  if (fetchError || !pageData || !pageData.teacherClasses || !pageData.teacherInfo) {
    pageData = { teacherInfo: { id: teacherUserId, name: session?.user?.name || "Teacher", email: session?.user?.email || "" } as any, teacherClasses: [] } as any as TeacherClassesPageData;
  }

  return (
    <TeachersSubjectListPage
      teacherInfo={pageData.teacherInfo}
      themeSettings={pageData.themeSettings}
      teacherUserId={teacherUserId} 
      teacherClasses={pageData.teacherClasses}
      adminSlug={slug}
    />
  );
}
