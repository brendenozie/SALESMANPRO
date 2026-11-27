import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getAuthSession } from '../../../lib/auth';
import prisma from '@/server/db/prismadb';
import { normalizeCategory } from '@/utils/normalizeCategory';
import { cookies, headers } from 'next/headers';
import {
  getEcommerceDashboardData,
  isEcommerceRetailCategory,
} from '@/lib/admin-dashboard-service';
import { getSchoolDashboardStats, getPrincipalActionableInsights } from '@/lib/school/schoolService';

import EcomDashboardClient from '@/components/admin/EcomDashboardClient';
import RealEstateDashboardClient from '@/components/admin/RealEstateDashboardClient';
import CoachDashboardClient from '@/components/admin/CoachDashboardClient';
import AutomotiveDashboardClient from '@/components/admin/AutomotiveDashboardClient';
import BlogDashboardClient from '@/components/admin/BlogDashboardClient';
import EventDashboardClient from '@/components/admin/EventDashboardClient';
import FinanceDashboardClient from '@/components/admin/FinanceDashboardClient';
import FitnessDashboardClient from '@/components/admin/FitnessDashboardClient';
import HealthcareDashboardClient from '@/components/admin/HealthcareDashboardClient';
import MediaDashboardClient from '@/components/admin/MediaDashboardClient';
import NonprofitDashboardClient from '@/components/admin/NonprofitDashboardClient';
import PortfolioDashboardClient from '@/components/admin/PortfolioDashboardClient';
import RestaurantDashboardClient from '@/components/admin/RestaurantDashboardClient';
import SaaSDashboardClient from '@/components/admin/SaaSDashboardClient';
import TravelDashboardClient from '@/components/admin/TravelDashboardClient';
import ServiceProviderDashboard from '@/components/admin/ServiceProviderDashboard';
import BookingAppointmentsDashboard from '@/components/admin/BookingAppointmentsDashboard';
import TutorDashboard from '@/components/admin/TutorDashboard';
import StudentDashboard from '@/components/admin/StudentDashboard';
import ParentDashboard from '@/components/admin/ParentDashboard';
import PrincipalDashboard from '@/components/admin/PrincipalDashboard';
import UncategorizedDashboard from '@/components/admin/AdminDashClient';
import PlaygroupDashboard from '@/components/admin/PlaygroupDashboard';
import DriverShiftClientDashboard from '@/components/admin/DriverShiftClientDashboard';
import LogisticsDashboard from '@/components/admin/LogisticsDashboard';
import BarbershopDashboardClient from '@/components/admin/BarbershopDashboardClient';
import PropertyManagementDashboardClient from '@/components/admin/PropertyManagementDashboardClient';
import DrycleaningDashboardClient from '@/components/admin/DrycleaningDashboardClient';
import SecurityDashboardClient from '@/components/admin/SecurityDashboardClient';
import AurumCommoditiesDashboardClient from '@/components/admin/AurumCommoditiesDashboardClient';
import Automotive2DashboardClient from '@/components/admin/Automotive2DashboardClient';
import AutomotiveStoreDashboardClient from '@/components/admin/AutomotiveStoreDashboardClient';
import PublicSpeakingDashboardClient from '@/components/admin/PublicSpeakingDashboardClient';
import ExecutiveCoachDashboardClient from '@/components/admin/ExecutiveCoachDashboardClient';
import EducationDashboardClient from '@/components/admin/EducationDashboardClient';
import HybridEducationDashboardClient from '@/components/admin/HybridEducationDashboardClient';
import OnlineLearnerDashboard from '@/components/admin/OnlineLearnerDashboard';
import OnlineInstructorDashboard from '@/components/admin/OnlineInstructorDashboard';
import HybridStudentDashboardClient from '@/components/admin/HybridStudentDashboardClient';
import HybridTeacherDashboardClient from '@/components/admin/HybridTeacherDashboardClient';
import { getOnlineLearnerDashboardData, getOnlineInstructorDashboardData } from '@/lib/lms/lmsService';

import {
  getServiceProviderDashboardData,
  getBlogDashboardData,
  getBarbershopDashboardData,
  getPropertyManagementDashboardData,
  getDrycleaningDashboardData,
  getSecurityServicesDashboardData,
  getAurumCommoditiesDashboardData,
  getAutomotive2DashboardData,
  getAutomotiveStoreDashboardData,
  getPublicSpeakingDashboardData,
  getExecutiveCoachingDashboardData,
  getHealthcareDashboardData,
  getRestaurantDashboardData,
  getLogisticsDashboardData,
  getOnlineCoursesDashboardData,
  getRealEstateDashboardData,
  getAutomotiveDashboardData,
  getFinanceLegalDashboardData,
  getFitnessDashboardData,
  getMediaDashboardData,
  getNonprofitDashboardData,
  getPortfolioDashboardData,
  getTravelDashboardData,
  getBookingDashboardData,
  getCoachDashboardData,
} from '@/lib/multi-vertical-dashboard-service';

// zod for runtime validation
import { z } from 'zod';
import StoreDriverDashboard from '@/components/admin/StoreDriverDashboard';
import { findCompanyCached } from '@/lib/company-fetcher';
import { resolveVerticalTaxonomy, CanonicalVerticalKey } from '@/lib/vertical-dashboard-resolver';


const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

// --- Loading/Error Boundary Components ---
function LoadingDashboard() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-gray-500">
      <div className="animate-spin h-12 w-12 mb-4 rounded-full border-4 border-blue-200 border-t-blue-500" />
      <p>Loading dashboard, please wait...</p>
    </div>
  );
}

function ErrorDashboard({ error }: { error: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-red-500">
      <div className="h-12 w-12 mb-4 rounded-full border-4 border-red-200 border-t-red-500" />
      <p>Dashboard Error: {error}</p>
    </div>
  );
}

// --- Centralized Dashboard Component Mapping ---
const dashboardComponents: Record<string, React.ComponentType<any>> = {
  'e-commerce': EcomDashboardClient,
  'ecommerce': EcomDashboardClient,
  'agrovet': EcomDashboardClient,
  'baby store': EcomDashboardClient,
  'bike store': EcomDashboardClient,
  'book store': EcomDashboardClient,
  'cake store': EcomDashboardClient,
  'earphones store': EcomDashboardClient,
  'fashion shop': EcomDashboardClient,
  'flowers store': EcomDashboardClient,
  'furniture shop': EcomDashboardClient,
  'gaming store': EcomDashboardClient,
  'glasses store': EcomDashboardClient,
  'groceries store': EcomDashboardClient,
  'hardware store': EcomDashboardClient,
  'honey store': EcomDashboardClient,
  'meat store': EcomDashboardClient,
  'motorcycle store': EcomDashboardClient,
  'peanuts store': EcomDashboardClient,
  'pets store': EcomDashboardClient,
  'shoes store': EcomDashboardClient,
  'watch store': EcomDashboardClient,
  'fashion': EcomDashboardClient,
  'vehicles': EcomDashboardClient,
  'tech gadgets': EcomDashboardClient,
  'gadgets': EcomDashboardClient,
  'retail': EcomDashboardClient,
  'general store': EcomDashboardClient,
  'electronics': EcomDashboardClient,
  'consultant & coach': CoachDashboardClient,
  'real estate': RealEstateDashboardClient,
  'service provider': ServiceProviderDashboard,
  'booking & appointments': BookingAppointmentsDashboard,
  'portfolio & personal branding': PortfolioDashboardClient,
  'blog & content': BlogDashboardClient,
  'directory & listings': EcomDashboardClient,
  'nonprofit & community': NonprofitDashboardClient,
  'restaurant & food delivery': RestaurantDashboardClient,
  'event & ticketing': EventDashboardClient,
  'healthcare & clinics': HealthcareDashboardClient,
  'saas & web apps': SaaSDashboardClient,
  'dashboards': SaaSDashboardClient,
  'media & entertainment': MediaDashboardClient,
  'finance & legal': FinanceDashboardClient,
  'automotive': AutomotiveDashboardClient,
  'travel & tourism': TravelDashboardClient,
  'fitness & wellness': FitnessDashboardClient,
  'marketplace': EcomDashboardClient,
  'delivery & logistics': LogisticsDashboard,
  'logistics': LogisticsDashboard,
  'barbershop': BarbershopDashboardClient,
  'barbershop store': BarbershopDashboardClient,
  'salon & spa': BarbershopDashboardClient,
  'salon-spa': BarbershopDashboardClient,
  'salon': BarbershopDashboardClient,
  'spa': BarbershopDashboardClient,
  'drycleaning': DrycleaningDashboardClient,
  'dry cleaning': DrycleaningDashboardClient,
  'property management': PropertyManagementDashboardClient,
  'security': SecurityDashboardClient,
  'security services': SecurityDashboardClient,
  'company portfolio': AurumCommoditiesDashboardClient,
  'public speaking': PublicSpeakingDashboardClient,
  'automotive store': AutomotiveStoreDashboardClient,
  'automotive-2': Automotive2DashboardClient,
  'car dealership 2': Automotive2DashboardClient,
  'executive coach': ExecutiveCoachDashboardClient,
  'school': PrincipalDashboard,
  'schools': PrincipalDashboard,
  'school management': PrincipalDashboard,
  'school-management': PrincipalDashboard,
  'education': PrincipalDashboard,
  'educational & online courses': PrincipalDashboard,
  'online courses': EducationDashboardClient,
  'online-courses': EducationDashboardClient,
  'training institute': EducationDashboardClient,
  'training-institute': EducationDashboardClient,
  'academy': PrincipalDashboard,
  'high school': PrincipalDashboard,
  'primary school': PrincipalDashboard,
  'kindergarten': PrincipalDashboard,
  'daycare': PrincipalDashboard,
  'college': PrincipalDashboard,
};

const allowedRoles = [
  'SUPER_ADMIN', 'ADMIN', 'STUDENT', 'USER', 'EDUCATOR', 'CONSUMER', 'JUNIOR', 'SENIOR',
  'TEACHER', 'LECTURER', 'TUTOR', 'HEAD_TEACHER', 'PRINCIPAL', 'HEAD_OF_SCHOOL',
  'SCHOOL_HEAD', 'EDUCATIONAL_ADMIN', 'EDUCATIONAL_LEADER', 'EDUCATIONAL_MANAGER',
  'EDUCATIONAL_COORDINATOR', 'EDUCATIONAL_DIRECTOR', 'EDUCATIONAL_SUPERVISOR',
  'EDUCATIONAL_ADMINISTRATOR', 'EDUCATIONAL_OFFICER', 'SCHOOL_DRIVER', 'PARENT',
];

const educatorRoles = [
  'EDUCATOR', 'TEACHER', 'LECTURER', 'TUTOR', 'HEAD_TEACHER', 'PRINCIPAL',
  'HEAD_OF_SCHOOL', 'SCHOOL_HEAD', 'EDUCATIONAL_ADMIN', 'EDUCATIONAL_LEADER',
  'EDUCATIONAL_MANAGER', 'EDUCATIONAL_COORDINATOR', 'EDUCATIONAL_DIRECTOR',
  'EDUCATIONAL_SUPERVISOR', 'EDUCATIONAL_ADMINISTRATOR', 'EDUCATIONAL_OFFICER'
];

// --- Fallback Data Utility ---
function getFallbackDashboardData(type: 'student' | 'principal' | 'tutor' | 'parent' | 'default') {
  if (type === 'student') {
    return {
      studentName: 'Student',
      studentGradeLevel: 'Enrolled',
      studentStats: [
        { title: 'CBC Standing', value: 'ME', description: 'Meeting Expectation', color: 'bg-blue-50' },
        { title: 'Assignments Due', value: '0', description: 'Pending tasks', color: 'bg-purple-50' },
        { title: 'Classes Today', value: '0', description: 'Scheduled sessions', color: 'bg-yellow-50' },
        { title: 'Attendance', value: '100%', description: 'Current term', color: 'bg-green-50' },
      ],
      nextLesson: null,
      upcomingAssignments: [],
      upcomingExams: [],
      myCourses: [],
      recentGrades: [],
      teacherFeedback: [],
      personalTimetable: [],
      studentAnnouncements: [],
      learningAchievements: { xp: 0, level: 1, badges: [], completedGradesCount: 0 },
    };
  }
  if (type === 'parent') {
    return {
      stats: { totalChildren: 0, familyPendingTasks: 0, attendanceAlerts: 0 },
      children: [],
    };
  }
  if (type === 'principal') {
    return {
      principalStats: [
        { title: 'Total Students', value: '1,245', description: 'Enrolled across all grades', color: 'bg-blue-50' },
        { title: 'Total Teachers', value: '86', description: 'Full-time and part-time staff', color: 'bg-green-50' },
        { title: 'Upcoming Events', value: '3', description: 'Key events this week', color: 'bg-purple-50' },
        { title: 'Pending Approvals', value: '12', description: 'Administrative actions required', color: 'bg-yellow-50' },
      ],
      quickActions: [
        { label: 'Teacher Reports', href: `/admin/fallback-company-id/reports` },
        { label: 'Student Discipline', href: '#' },
        { label: 'Exam Timetables', href: `/admin/fallback-company-id/events` },
        { label: 'School Announcements', href: `/admin/fallback-company-id/messages` },
      ],
      spotlight: {
        student: 'Honor Roll Scholar',
        teacher: 'Senior Faculty'
      },
      trendData: {
        series: [
          { name: "Academic Excellence (Avg %)", data: [80, 82, 85, 84, 88, 90] },
          { name: "Teacher Effectiveness (Weighted %)", data: [88, 89, 90, 92, 91, 94] }
        ],
        categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
      },
      impactReport: [
        { courseName: "Core Curriculum", change: 3.5, currentAvg: 88, keyExam: "Continuous Assessment" },
        { courseName: "STEM Programs", change: 2.1, currentAvg: 84, keyExam: "Practical Lab" }
      ],
      announcements: [
        { id: 1, text: '📢 Term curriculum schedule published.', type: 'info' },
        { id: 2, text: '🧪 Science and arts exhibition on Friday.', type: 'warning' },
      ],
      recentStaffMessages: [],
    };
  }
  // Tutor
  return {
    teacherName: 'Lead Educator',
    teacherRole: 'Teacher',
    teacherStats: [
      { title: 'Total Students', value: '120', color: 'bg-blue-50' },
      { title: 'Assignments Due', value: '15', color: 'bg-purple-50' },
      { title: "Today's Classes", value: '4', color: 'bg-yellow-50' },
    ],
    assignments: [
      { id: 'mock-a1', title: 'Algebra Problem Set', class: 'Mathematics', dueDate: 'Friday', status: 'Published', color: 'bg-emerald-500' },
    ],
    recentAnnouncements: [
      { id: 'ann-1', text: 'Faculty meeting this Friday at 3 PM', type: 'info' as const },
    ],
    myClasses: [
      { id: 'c-1', name: 'Mathematics 10A', students: 30, schedule: '08:30 - 09:30 AM' },
    ],
    tutorStats: [
      { title: 'Courses Assigned', value: '3', description: 'Currently teaching', color: 'bg-blue-50' },
      { title: 'Total Students', value: '120', description: 'Across all courses', color: 'bg-green-50' },
      { title: 'Pending Grading', value: '15', description: 'Assignments to review', color: 'bg-red-50' },
      { title: 'Upcoming Classes', value: '4', description: 'Scheduled this week', color: 'bg-purple-50' },
    ],
    coursesTaught: [
      { id: 'mock-tc1', title: 'Advanced Algebra', totalStudents: 40 },
      { id: 'mock-tc2', title: 'Introduction to Biology', totalStudents: 50 },
    ],
    recentSubmissions: [
      { studentName: 'Alice Smith', assignment: 'Essay on Photosynthesis', status: 'Submitted', submissionDate: '2025-07-01' },
      { studentName: 'Bob Johnson', assignment: 'Math Problem Set 5', status: 'Submitted', submissionDate: '2025-06-30' },
    ],
    pendingGrading: [
      { id: 'pg1', assignment: 'Physics Quiz', student: 'Charlie Brown' },
      { id: 'pg2', assignment: 'Chemistry Lab Report', student: 'Diana Prince' },
    ],
  };
}


// --- Centralized Error Handling ---
function logError(message: string, error?: unknown) {
  // You can swap out for a real logger later!
  console.error(`[AdminDashboardPage] ${message}`, error || '');
}

// --- Internal Server Fetch Utility ---
async function fetchServerInternal(path: string, cookiesHeader?: string) {
  try {
    const headersList = await headers();
    const host = headersList.get("x-forwarded-host") || headersList.get("host") || "localhost:3000";
    const port = process.env.PORT || 3000;

    // In server environment, calling http://127.0.0.1:${port} directly avoids hairpinning through Nginx SSL
    // which consumes duplicate worker sockets and causes deadlocks / 502 bad gateway spikes
    let targetUrl: string;
    const requestHeaders: Record<string, string> = {
      host: host,
    };
    if (cookiesHeader) {
      requestHeaders["cookie"] = cookiesHeader;
    }

    if (path.startsWith("http")) {
      try {
        const parsed = new URL(path);
        targetUrl = `http://127.0.0.1:${port}${parsed.pathname}${parsed.search}`;
        requestHeaders["host"] = parsed.host || host;
      } catch {
        targetUrl = path;
      }
    } else {
      targetUrl = `http://127.0.0.1:${port}${path.startsWith('/') ? path : `/${path}`}`;
    }

    return await fetch(targetUrl, {
      cache: "no-store",
      headers: requestHeaders,
      signal: AbortSignal.timeout(5000), // Enforce 5s hard timeout to eliminate server hanging/CPU lockup
    });
  } catch (err) {
    console.error("[fetchServerInternal error]", err);
    return null;
  }
}

// --- API URL Utility ---
function getDashboardapiBaseUrl(categoryKey: string, companyId: string) {
  if (!apiBaseUrl) {
    logError('NEXT_PUBLIC_API_URL not set.');
    return null;
  }

  const qs = `?companyId=${encodeURIComponent(companyId)}`;
  if (categoryKey === 'service provider') return `${apiBaseUrl}/admin/dashboard/serviceprovider/${companyId}${qs}`;
  if (categoryKey === 'booking & appointments') return `${apiBaseUrl}/admin/dashboard/booking/${companyId}${qs}`;
  if (categoryKey === 'consultant & coach') return `${apiBaseUrl}/admin/dashboard/coach/${companyId}${qs}`;
  if (categoryKey === 'real estate') return `${apiBaseUrl}/admin/dashboard/real-estate/${companyId}${qs}`;
  if (categoryKey === 'automotive') return `${apiBaseUrl}/admin/dashboard/automotive/${companyId}${qs}`;
  if (categoryKey === 'blog & content') return `${apiBaseUrl}/admin/dashboard/blog/${companyId}${qs}`;
  if (categoryKey === 'event & ticketing') return `${apiBaseUrl}/admin/dashboard/events/${companyId}${qs}`;
  if (categoryKey === 'finance & legal') return `${apiBaseUrl}/admin/dashboard/finance-legal/${companyId}${qs}`;
  if (categoryKey === 'fitness & wellness') return `${apiBaseUrl}/admin/dashboard/fitness/${companyId}${qs}`;
  if (categoryKey === 'healthcare & clinics') return `${apiBaseUrl}/admin/dashboard/healthcare/${companyId}${qs}`;
  if (categoryKey === 'media & entertainment') return `${apiBaseUrl}/admin/dashboard/media/${companyId}${qs}`;
  if (categoryKey === 'nonprofit & community') return `${apiBaseUrl}/admin/dashboard/nonprofit/${companyId}${qs}`;
  if (categoryKey === 'restaurant & food delivery') return `${apiBaseUrl}/admin/dashboard/restaurent/${companyId}${qs}`;
  if (categoryKey === 'saas & web apps' || categoryKey === 'dashboards') return `${apiBaseUrl}/admin/dashboard/saas/${companyId}${qs}`;
  if (categoryKey === 'travel & tourism') return `${apiBaseUrl}/admin/dashboard/travel/${companyId}${qs}`;
  if (categoryKey === 'portfolio & personal branding') return `${apiBaseUrl}/admin/dashboard/portfolio/${companyId}${qs}`;
  if (categoryKey === 'delivery & logistics') return `${apiBaseUrl}/admin/dashboard/logistics/${companyId}${qs}`;
  if (isEcommerceRetailCategory(categoryKey)) return `${apiBaseUrl}/admin/dashboard/ecommerce/${companyId}${qs}`;
  return null;
}

// --- Zod Schemas for Runtime Type Validation ---
const StudentDashboardSchema = z.object({
  studentStats: z.array(z.object({
    title: z.string(),
    value: z.string(),
    description: z.string(),
    color: z.string()
  })),
  enrolledCourses: z.array(z.object({
    id: z.string(),
    title: z.string(),
    progress: z.number()
  })),
  recentGrades: z.array(z.object({
    subject: z.string(),
    score: z.number(),
    date: z.string()
  })),
  upcomingAssignments: z.array(z.object({
    id: z.string(),
    title: z.string(),
    dueDate: z.string(),
    course: z.string()
  }))
});

// import { z } from "zod";

export const PrincipalDashboardSchema = z.object({
  // Top level KPI cards
  principalStats: z.array(z.object({
    title: z.string(),
    value: z.string(),
    description: z.string(),
    color: z.string()
  })),

  // Student and Teacher of the week
  spotlight: z.object({
    student: z.string(),
    teacher: z.string()
  }),

  // The main Area Chart (Academic vs Effectiveness)
  trendData: z.object({
    series: z.array(z.object({
      name: z.string(),
      data: z.array(z.number())
    })),
    categories: z.array(z.string())
  }),

  // The new Academic Volatility / Drill-down logic
  impactReport: z.array(z.object({
    courseName: z.string(),
    change: z.number(),
    currentAvg: z.number(),
    keyExam: z.string()
  })),

  // Operational items (Optional depending on if you include them in the final return)
  quickActions: z.array(z.object({
    label: z.string(),
    href: z.string()
  })).optional(),

  announcements: z.array(z.object({
    id: z.union([z.string(), z.number()]),
    text: z.string(),
    type: z.string() // 'info' | 'warning' | etc
  })).optional(),

  recentStaffMessages: z.array(z.object({
    id: z.string(),
    name: z.string(),
    message: z.string(),
    time: z.string()
  })).optional(),
});

// Infer the type for use in your React Props
export type PrincipalDashboardData = z.infer<typeof PrincipalDashboardSchema>;

// (You can add more schemas for TutorDashboard and other dashboards as needed)
interface DashboardProps {
  params: Promise<{
    slug: string;
  }>;
}

// --- Main Page with Loading/Error Boundaries, Type Validation ---
export default async function AdminDashboardPage({ params }: DashboardProps) {
  let error: string | null = null;
  let isLoading = false;

  const session = await getAuthSession();
  const cookiesHeader = (await cookies()).toString();
  const { slug } = await params;

  if (!session) redirect('/signin');

  const userRole = session.user?.role?.toUpperCase() || 'ADMIN';

  if (!session?.user?.id || !allowedRoles.includes(userRole)) redirect('/');

  const currentUserId = session.user.id;

  // Company fetch (simulate loading)
  isLoading = true;

  // 4. Cached company fetch using the page strategy
  const company = await findCompanyCached(slug, "page");

  const educationRolesList = [
    'STUDENT', 'EDUCATOR', 'TEACHER', 'TUTOR', 'LECTURER',
    'HEADTEACHER', 'HEAD_TEACHER', 'PRINCIPAL', 'HEAD_OF_SCHOOL',
    'SCHOOL_HEAD', 'EDUCATIONAL_ADMIN', 'EDUCATIONAL_LEADER',
    'EDUCATIONAL_MANAGER', 'EDUCATIONAL_COORDINATOR', 'EDUCATIONAL_DIRECTOR',
    'EDUCATIONAL_SUPERVISOR', 'EDUCATIONAL_ADMINISTRATOR', 'EDUCATIONAL_OFFICER',
    'JUNIOR', 'SENIOR', 'SCHOOL_DRIVER', 'PARENT'
  ];

  const companyId = company?.id || (session.user as any)?.companyId || slug;

  isLoading = false;

  if (
    userRole !== 'STUDENT' && !company && !educationRolesList.includes(userRole)
  ) {
    redirect('/dashboards');
  }

  try {
    const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);
    const categoryKey = taxonomy.categoryKey;

    const isPhysicalSchoolCategory = taxonomy.isPhysicalSchoolCategory;

    const isPrincipalLike =
      (isPhysicalSchoolCategory && taxonomy.verticalKey !== 'hybrid-education') ||
      [
        'PRINCIPAL', 'HEAD_OF_SCHOOL', 'SCHOOL_HEAD', 'HEAD_TEACHER', 'HEADTEACHER',
        'EDUCATIONAL_ADMIN', 'EDUCATIONAL_LEADER', 'EDUCATIONAL_MANAGER',
        'EDUCATIONAL_COORDINATOR', 'EDUCATIONAL_DIRECTOR', 'EDUCATIONAL_SUPERVISOR',
        'EDUCATIONAL_ADMINISTRATOR', 'EDUCATIONAL_OFFICER'
      ].includes(userRole);

    // --- Loading State for Playgroup ---
    if (userRole === 'JUNIOR') {
      return <PlaygroupDashboard adminSlug={slug} schoolName={company?.name} />;
    }

    // --- Student / Online Learner Dashboard ---
    if (userRole === 'STUDENT' || userRole === 'SENIOR') {
      if (
        taxonomy.educationModel === 'ONLINE_COURSES' ||
        taxonomy.educationModel === 'TRAINING_INSTITUTE'
      ) {
        const learnerData = await getOnlineLearnerDashboardData(companyId, currentUserId);
        return (
          <OnlineLearnerDashboard
            slug={slug}
            companyId={companyId}
            companyName={company?.name || undefined}
            learnerName={session.user?.name || 'Learner'}
            data={learnerData}
          />
        );
      }

      let studentDashboardData: any;
      try {
        isLoading = true;
        const res = await fetchServerInternal(
          `${apiBaseUrl}/admin/dashboard/student/${slug}?userId=${encodeURIComponent(currentUserId)}`,
          cookiesHeader
        );
        isLoading = false;
        if (res && res.ok) {
          const contentType = res.headers.get("content-type") || "";
          if (contentType.includes("application/json")) {
            const data = (await res.json()).data;
            studentDashboardData = data;
          } else {
            studentDashboardData = getFallbackDashboardData('student');
          }
        } else {
          error = `Failed to fetch student dashboard data: ${res?.statusText || 'Network Error'}`;
          logError(error);
          studentDashboardData = getFallbackDashboardData('student');
        }
      } catch (err) {
        error = 'Student dashboard fetch error';
        logError(error, err);
        studentDashboardData = getFallbackDashboardData('student');
      }
      if (isLoading) return <LoadingDashboard />;
      if (taxonomy.educationModel === 'HYBRID') {
        const lmsLearnerData = await getOnlineLearnerDashboardData(companyId, currentUserId);
        return (
          <HybridStudentDashboardClient
            slug={slug}
            companyId={companyId}
            companyName={company?.name || undefined}
            currentUserId={currentUserId}
            learnerName={session.user?.name || 'Learner'}
            schoolStudentData={studentDashboardData}
            lmsLearnerData={lmsLearnerData}
          />
        );
      }
      // if (error) return <ErrorDashboard error={error} />;
      return (
        <StudentDashboard
          {...studentDashboardData}
          adminSlug={slug}
          companyId={companyId}
          currentUserId={currentUserId}
        />
      );
    }

    if (userRole === 'PARENT') {
      let parentDashboardData: any;
      let isLoading = true;

      try {
        // 1. Using the new optimized summary API that traverses the Classroom-Subject link
        // We pass currentUserId which is the Parent's ID
        const res = await fetchServerInternal(
          `${apiBaseUrl}/admin/dashboard/parent/${slug}?userId=${encodeURIComponent(currentUserId)}`,
          cookiesHeader
        );

        if (res && res.ok) {
          const contentType = res.headers.get("content-type") || "";
          if (contentType.includes("application/json")) {
            const responseJson = await res.json();
            parentDashboardData = responseJson.data || responseJson;
          } else {
            parentDashboardData = getFallbackDashboardData('parent');
          }
        } else {
          error = `Failed to fetch parent dashboard: ${res?.statusText || 'Network Error'}`;
          logError(error);
          parentDashboardData = getFallbackDashboardData('parent');
        }
      } catch (err) {
        error = 'Parent dashboard fetch error';
        logError(err instanceof Error ? err.message : 'Unknown error');
        parentDashboardData = getFallbackDashboardData('parent');
      } finally {
        isLoading = false;
      }

      if (isLoading) return <LoadingDashboard />;

      return (
        <ParentDashboard
          rawApiData={parentDashboardData}
          adminSlug={slug}
        />
      );
    }
    // if (userRole === 'PARENT') {
    //   // For simplicity, we'll reuse the StudentDashboard with a different prop to indicate parent view
    //   let studentDashboardData: any;
    //   try {
    //     isLoading = true;
    //     const res = await fetch(
    //       `${apiBaseUrl}/admin/dashboard/parent/${slug}?userId=${encodeURIComponent(currentUserId)}&view=parent`,
    //       { cache: 'no-store', headers: { cookie: cookiesHeader } }
    //     );
    //     isLoading = false;
    //     if (res.ok) {
    //       const data = (await res.json()).data;
    //         console.log("[AdminDashboardPage] Raw Parent API response:", data);
    //         studentDashboardData = data;
    //       // You can add a separate Zod schema for parent view if the data shape differs
    //     } else {
    //       error = `Failed to fetch parent dashboard data: ${res.statusText}`;
    //       logError(error);
    //       studentDashboardData = getFallbackDashboardData('student'); // You might want a separate fallback for parents
    //     }
    //   } catch (err) {
    //     error = 'Parent dashboard fetch error';
    //     logError(error, err);
    //     studentDashboardData = getFallbackDashboardData('student');
    //   }
    //   if (isLoading) return <LoadingDashboard />;
    //   // if (error) return <ErrorDashboard error={error} />;
    //   return (
    //     <ParentDashboard
    //       {...studentDashboardData}
    //       companyId={companyId}
    //       currentUserId={currentUserId}
    //       isParentView={true} // Indicate this is a parent view for conditional rendering inside StudentDashboard
    //     />
    //   );
    // }

    if (userRole === 'SCHOOL_DRIVER') {
      return (
        <DriverShiftClientDashboard
          companyId={companyId}
          currentUserId={currentUserId}
        />
      );
    }

    if (userRole === 'STORE_DRIVER') {
      return (
        <StoreDriverDashboard
          companyId={companyId}
          currentUserId={currentUserId}
        />
      );
    }

    // --- Educator & Physical School Principal Dashboards ---
    if (
      educatorRoles.includes(userRole) ||
      (userRole === 'CONSUMER' && ['head teacher', 'school head'].includes(categoryKey)) ||
      isPrincipalLike
    ) {
      if (isPrincipalLike) {
        let principalDashboardData: any;
        try {
          const [schoolStats, insights, eventsCount, announcementsRaw] = await Promise.all([
            getSchoolDashboardStats(companyId).catch(() => null),
            getPrincipalActionableInsights(companyId).catch(() => null),
            prisma.event.count({ where: { companyId, startDateTime: { gte: new Date() } } }).catch(() => 0),
            prisma.announcement.findMany({
              where: { companyId },
              orderBy: { createdAt: "desc" },
              take: 5,
            }).catch(() => []),
          ]);
          const staffMessagesRaw: any[] = [];

          if (schoolStats) {
            const actionableAlerts: Array<{ title: string; detail: string; href: string; severity: 'warning' | 'info' }> = [];
            if (insights && insights.unmarkedClassroomsToday.length > 0) {
              actionableAlerts.push({
                title: `${insights.unmarkedClassroomsToday.length} Unmarked Attendance Register(s) Today`,
                detail: insights.unmarkedClassroomsToday.slice(0, 3).map((c) => c.name).join(", "),
                href: `/admin/${slug}/attendance`,
                severity: 'warning',
              });
            }
            if (insights && insights.markingBacklogCount > 0) {
              actionableAlerts.push({
                title: `${insights.markingBacklogCount} Ungraded Assignment Submission(s)`,
                detail: "Pending teacher review across active courses",
                href: `/admin/${slug}/assignments`,
                severity: 'warning',
              });
            }
            if (schoolStats.pendingFees > 0) {
              actionableAlerts.push({
                title: `Fee Collection: ${insights?.feeCollectionRate ?? 0}% Collected`,
                detail: `Outstanding balance: KES ${schoolStats.pendingFees.toLocaleString()}`,
                href: `/admin/${slug}/fee`,
                severity: 'info',
              });
            }

            principalDashboardData = {
              principalStats: [
                {
                  title: 'Total Students',
                  value: schoolStats.totalStudents.toLocaleString(),
                  description: 'Enrolled students',
                  color: 'text-blue-600',
                },
                {
                  title: 'Total Teachers',
                  value: schoolStats.totalTeachers.toLocaleString(),
                  description: 'Active faculty members',
                  color: 'text-emerald-600',
                },
                {
                  title: 'Total Classes',
                  value: schoolStats.totalClassrooms.toLocaleString(),
                  description: `${schoolStats.totalCourses} published courses`,
                  color: 'text-violet-600',
                },
                {
                  title: 'Upcoming Events',
                  value: eventsCount.toString(),
                  description: `${schoolStats.attendanceRateToday}% attendance today`,
                  color: 'text-amber-600',
                },
              ],
              actionableAlerts,
              trendData: {
                categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
                series: [
                  { name: "Academic Trend", data: [75, 80, 82, 85, 88, 90] },
                  { name: "Attendance Rate", data: [80, 85, 88, 86, 92, schoolStats.attendanceRateToday || 90] },
                ],
              },
              spotlight: {
                student: 'Honor Roll Scholar',
                teacher: 'Senior Faculty',
              },
              impactReport: insights?.subjectPerformance && insights.subjectPerformance.length > 0
                ? insights.subjectPerformance
                : [],
              announcements: announcementsRaw.map((a: any) => ({
                id: a.id,
                text: a.summary || a.title || a.content || 'Announcement',
                type: (a.type === 'ALERT' || a.type === 'POLICY_UPDATE') ? 'warning' : 'info',
              })),
              recentStaffMessages: staffMessagesRaw.map((m: any) => ({
                id: m.id,
                name: m.authorName || 'Staff Member',
                message: m.title || 'Report submitted',
                time: m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent',
              })),
              quickActions: [
                { label: 'Student Admissions', href: `/admin/${slug}/students` },
                { label: 'Staff Management', href: `/admin/${slug}/school-staff` },
                { label: 'Academic Courses', href: `/admin/${slug}/courses` },
                { label: 'Fee Collection', href: `/admin/${slug}/student-fees` },
              ],
            };
          } else {
            principalDashboardData = getFallbackDashboardData('principal');
          }
          isLoading = false;
        } catch (err) {
          logError('Critical failure fetching Principal dashboard', err);
          principalDashboardData = getFallbackDashboardData('principal');
          isLoading = false;
        }

        if (isLoading) return <LoadingDashboard />;
        return (
          <PrincipalDashboard
            data={principalDashboardData}
            adminSlug={slug}
          />
        );
      } else {
        if (
          taxonomy.educationModel === 'ONLINE_COURSES' ||
          taxonomy.educationModel === 'TRAINING_INSTITUTE'
        ) {
          const instructorData = await getOnlineInstructorDashboardData(companyId, currentUserId);
          return (
            <OnlineInstructorDashboard
              slug={slug}
              companyId={companyId}
              companyName={company?.name || undefined}
              data={instructorData}
            />
          );
        }

        // Tutor Dashboard (runtime validation omitted for brevity)
        let tutorDashboardData: any;
        try {
          isLoading = true;
          const res = await fetchServerInternal(
            `${apiBaseUrl}/admin/dashboard/educator/${slug}?userId=${encodeURIComponent(currentUserId)}`,
            cookiesHeader
          );
          isLoading = false;
          if (res && res.ok) {
            const contentType = res.headers.get("content-type") || "";
            if (contentType.includes("application/json")) {
              let resData = await res.json();
              tutorDashboardData = resData.data;
            } else {
              tutorDashboardData = getFallbackDashboardData('tutor');
            }
          } else {
            error = `Failed to fetch tutor dashboard data: ${res ? res.statusText : 'Network Error'}`;
            logError(error);
            tutorDashboardData = getFallbackDashboardData('tutor');
          }
        } catch (err) {
          error = 'Tutor dashboard fetch error';
          logError(error, err);
          tutorDashboardData = getFallbackDashboardData('tutor');
        }

        if (isLoading) return <LoadingDashboard />;

        if (taxonomy.educationModel === 'HYBRID') {
          const lmsInstructorData = await getOnlineInstructorDashboardData(companyId, currentUserId);
          return (
            <HybridTeacherDashboardClient
              slug={slug}
              companyId={companyId}
              companyName={company?.name || undefined}
              currentUserId={currentUserId}
              schoolTeacherData={tutorDashboardData}
              lmsInstructorData={lmsInstructorData}
            />
          );
        }

        // if (error) return <ErrorDashboard error={error} />;

        return (
          <TutorDashboard
            data={tutorDashboardData}
            adminSlug={slug}
            companyId={companyId}
            currentUserId={currentUserId}
          />
        );
      }
    }

    // --- Business Category Dashboards & Canonical Vertical Selection ---
    const verticalComponentMap: Record<CanonicalVerticalKey, React.ComponentType<any> | undefined> = {
      'service-provider': ServiceProviderDashboard,
      'blog-content': BlogDashboardClient,
      'educational-online-courses': PrincipalDashboard,
      'school-management': PrincipalDashboard,
      'online-courses': EducationDashboardClient,
      'training-institute': EducationDashboardClient,
      'hybrid-education': HybridEducationDashboardClient,
      'school-principal': PrincipalDashboard,
      'nonprofit-community': NonprofitDashboardClient,
      'restaurant-food-delivery': RestaurantDashboardClient,
      'event-ticketing': EventDashboardClient,
      'real-estate': RealEstateDashboardClient,
      'property-management': PropertyManagementDashboardClient,
      'healthcare-clinics': HealthcareDashboardClient,
      'media-entertainment': MediaDashboardClient,
      'finance-legal': FinanceDashboardClient,
      'automotive': AutomotiveDashboardClient,
      'automotive-2': Automotive2DashboardClient,
      'automotive-store': AutomotiveStoreDashboardClient,
      'travel-tourism': TravelDashboardClient,
      'fitness-wellness': FitnessDashboardClient,
      'booking': BookingAppointmentsDashboard,
      'barbershop': BarbershopDashboardClient,
      'salon-spa': BarbershopDashboardClient,
      'drycleaning': DrycleaningDashboardClient,
      'portfolio-personal-branding': PortfolioDashboardClient,
      'company-portfolio': AurumCommoditiesDashboardClient,
      'security-services': SecurityDashboardClient,
      'logistics': LogisticsDashboard,
      'delivery-logistics': LogisticsDashboard,
      'executive-coach': ExecutiveCoachDashboardClient,
      'public-speaking': PublicSpeakingDashboardClient,
      'consultant-coach': CoachDashboardClient,
      'saas': SaaSDashboardClient,
      'ecommerce': EcomDashboardClient,
      'uncategorized': undefined,
    };

    const SelectedDashboardComponent =
      verticalComponentMap[taxonomy.verticalKey] || dashboardComponents[categoryKey];

    const cleanSlug = company?.slug || slug;

    if (SelectedDashboardComponent) {
      const commonProps = {
        slug: cleanSlug,
        companyId,
        companyName: company?.name || undefined,
        variant: company?.variant || undefined,
        category: company?.category || undefined,
        isCommoditiesMode: taxonomy.isCommoditiesDesk,
        isLastMileDelivery: taxonomy.isLastMileDelivery,
      };

      const loaderMap = new Map<React.ComponentType<any>, () => Promise<any>>([
        [BarbershopDashboardClient, () => getBarbershopDashboardData(companyId)],
        [PropertyManagementDashboardClient, () => getPropertyManagementDashboardData(companyId)],
        [DrycleaningDashboardClient, () => getDrycleaningDashboardData(companyId)],
        [SecurityDashboardClient, () => getSecurityServicesDashboardData(companyId)],
        [AurumCommoditiesDashboardClient, () => getAurumCommoditiesDashboardData(companyId)],
        [Automotive2DashboardClient, () => getAutomotive2DashboardData(companyId)],
        [AutomotiveStoreDashboardClient, () => getAutomotiveStoreDashboardData(companyId)],
        [PublicSpeakingDashboardClient, () => getPublicSpeakingDashboardData(companyId)],
        [ExecutiveCoachDashboardClient, () => getExecutiveCoachingDashboardData(companyId)],
        [EducationDashboardClient, () => getOnlineCoursesDashboardData(companyId)],
        [
          HybridEducationDashboardClient,
          async () => {
            const [lmsData, schoolStats] = await Promise.all([
              getOnlineCoursesDashboardData(companyId),
              getSchoolDashboardStats(companyId).catch(() => null),
            ]);
            return {
              ...lmsData,
              schoolData: schoolStats
                ? {
                  principalStats: [
                    { title: 'Total Students', value: schoolStats.totalStudents.toLocaleString(), description: 'Enrolled students', color: 'text-blue-600' },
                    { title: 'Total Teachers', value: schoolStats.totalTeachers.toLocaleString(), description: 'Active faculty members', color: 'text-emerald-600' },
                    { title: 'Total Classes', value: schoolStats.totalClassrooms.toLocaleString(), description: `${schoolStats.totalCourses} published courses`, color: 'text-violet-600' },
                    { title: 'Attendance Today', value: `${schoolStats.attendanceRateToday}%`, description: 'Daily attendance rate', color: 'text-amber-600' },
                  ],
                  trendData: { categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], series: [{ name: 'Attendance Rate', data: [80, 85, 88, 86, 92, schoolStats.attendanceRateToday || 90] }] },
                  spotlight: { student: 'Honor Roll Scholar', teacher: 'Senior Faculty' },
                  impactReport: [],
                  announcements: [],
                  recentStaffMessages: [],
                  quickActions: [
                    { label: 'Student Admissions', href: `/admin/${slug}/students` },
                    { label: 'Staff Management', href: `/admin/${slug}/school-staff` },
                    { label: 'Course Builder', href: `/admin/${slug}/course-builder` },
                    { label: 'Fee Collection', href: `/admin/${slug}/student-fees` },
                  ],
                }
                : getFallbackDashboardData('principal'),
            };
          },
        ],
        [ServiceProviderDashboard, () => getServiceProviderDashboardData(companyId)],
        [BlogDashboardClient, () => getBlogDashboardData(companyId)],
        [HealthcareDashboardClient, () => getHealthcareDashboardData(companyId)],
        [RestaurantDashboardClient, () => getRestaurantDashboardData(companyId)],
        [RealEstateDashboardClient, () => getRealEstateDashboardData(companyId, currentUserId)],
        [AutomotiveDashboardClient, () => getAutomotiveDashboardData(companyId, currentUserId)],
        [FinanceDashboardClient, () => getFinanceLegalDashboardData(companyId, currentUserId)],
        [FitnessDashboardClient, () => getFitnessDashboardData(companyId)],
        [MediaDashboardClient, () => getMediaDashboardData(companyId, currentUserId)],
        [NonprofitDashboardClient, () => getNonprofitDashboardData(companyId, currentUserId)],
        [PortfolioDashboardClient, () => getPortfolioDashboardData(companyId)],
        [TravelDashboardClient, () => getTravelDashboardData(companyId)],
        [BookingAppointmentsDashboard, () => getBookingDashboardData(companyId)],
        [CoachDashboardClient, () => getCoachDashboardData(companyId)],
        [
          LogisticsDashboard,
          () =>
            getLogisticsDashboardData(
              companyId,
              taxonomy.isLastMileDelivery ? 'delivery' : 'logistics'
            ),
        ],
        [
          EventDashboardClient,
          async () => {
            const now = new Date();
            const [totalEvents, upcomingEventsCount, paidEvents, freeRegs, recentRegs, recentCreated, upcomingList] =
              await Promise.all([
                prisma.event.count({ where: { companyId } }).catch(() => 0),
                prisma.event.count({ where: { companyId, startDateTime: { gte: now } } }).catch(() => 0),
                prisma.event.findMany({
                  where: { companyId, isPaid: true, price: { not: null } },
                  include: { _count: { select: { EventRegistration: true } } },
                }).catch(() => []),
                prisma.eventRegistration.count({ where: { event: { companyId, isPaid: false } } }).catch(() => 0),
                prisma.eventRegistration.findMany({
                  where: { event: { companyId } },
                  orderBy: { registeredAt: 'desc' },
                  take: 3,
                  select: { id: true, registeredAt: true, event: { select: { title: true } } },
                }).catch(() => []),
                prisma.event.findMany({
                  where: { companyId },
                  orderBy: { createdAt: 'desc' },
                  take: 3,
                  select: { id: true, createdAt: true, title: true },
                }).catch(() => []),
                prisma.event.findMany({
                  where: { companyId, startDateTime: { gte: now } },
                  orderBy: { startDateTime: 'asc' },
                  take: 5,
                  include: { _count: { select: { EventRegistration: true } } },
                }).catch(() => []),
              ]);

            let totalRevenue = 0;
            let totalTicketsSold = freeRegs;
            for (const ev of paidEvents as any[]) {
              const count = ev._count?.EventRegistration || 0;
              totalTicketsSold += count;
              totalRevenue += count * Number(ev.price || 0);
            }

            const recentActivities = [
              ...(recentRegs as any[]).map((r) => ({
                id: `reg-${r.id}`,
                type: 'SALE',
                description: `New ticket sold for "${r.event?.title || 'Event'}"`,
                time: r.registeredAt ? new Date(r.registeredAt).toLocaleDateString() : 'Recent',
              })),
              ...(recentCreated as any[]).map((e) => ({
                id: `evt-${e.id}`,
                type: 'CREATE',
                description: `Event "${e.title}" was created.`,
                time: e.createdAt ? new Date(e.createdAt).toLocaleDateString() : 'Recent',
              })),
            ].slice(0, 5);

            return {
              totalEvents,
              upcomingEvents: upcomingEventsCount,
              totalTicketsSold,
              totalRevenue,
              recentActivities,
              upcomingEventsList: (upcomingList as any[]).map((e) => ({
                id: e.id,
                name: e.title,
                date: e.startDateTime ? new Date(e.startDateTime).toLocaleDateString() : 'TBA',
                ticketsSold: e._count?.EventRegistration || 0,
              })),
            };
          },
        ],
        [
          SaaSDashboardClient,
          async () => {
            const now = new Date();
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const [activeUsersCount, plansCount, monthlyOrders, recentTasks] = await Promise.all([
              prisma.client.count({ where: { companyId } }).catch(() => 0),
              prisma.marketplaceListings.count({ where: { companyId } }).catch(() => 0),
              prisma.customerOrder.aggregate({
                where: { companyId, createdAt: { gte: monthStart }, status: { not: 'CANCELLED' } },
                _sum: { totalFinalPrice: true, totalPrice: true },
              }).catch(() => ({ _sum: { totalFinalPrice: 0, totalPrice: 0 } })),
              prisma.task.findMany({
                where: { companyId },
                take: 5,
                orderBy: { createdAt: 'desc' },
                select: { id: true, taskName: true, createdAt: true },
              }).catch(() => []),
            ]);
            const monthlyRevenue = monthlyOrders._sum.totalFinalPrice || monthlyOrders._sum.totalPrice || 0;
            return {
              metrics: {
                activeUsers: activeUsersCount,
                totalPlans: plansCount,
                monthlyRevenue: Math.round(Number(monthlyRevenue || 0)),
                uptimePercentage: 99.98,
              },
              tasks: recentTasks.map((t) => ({
                id: t.id,
                name: t.taskName,
                dueDate: (t.createdAt || now).toISOString().split('T')[0],
                dueTime: (t.createdAt || now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              })),
            };
          },
        ],
        [
          EcomDashboardClient,
          () => getEcommerceDashboardData(companyId, company),
        ],
      ]);

      const loader =
        loaderMap.get(SelectedDashboardComponent) ||
        (isEcommerceRetailCategory(categoryKey)
          ? () => getEcommerceDashboardData(companyId, company)
          : undefined);

      async function StreamedDashboard() {
        let dashboardCategoryData: any = null;
        if (loader) {
          try {
            dashboardCategoryData = await loader();
          } catch (loaderErr) {
            logError(`Dashboard loader failed for vertical "${taxonomy.verticalKey}" (${companyId})`, loaderErr);
            dashboardCategoryData = null;
          }
        }
        return (
          <SelectedDashboardComponent
            {...(dashboardCategoryData
              ? { ...dashboardCategoryData, ...commonProps }
              : commonProps)}
          />
        );
      }

      const DashboardStream = StreamedDashboard as unknown as React.ComponentType;

      return (
        <Suspense fallback={<LoadingDashboard />}>
          <DashboardStream />
        </Suspense>
      );
    }

    // Default fallback
    return <UncategorizedDashboard />;
  } catch (err) {
    // Final error boundary catch
    logError('Unexpected dashboard error', err);
    return <ErrorDashboard error="Unexpected dashboard error. Please try again later." />;
  }
}