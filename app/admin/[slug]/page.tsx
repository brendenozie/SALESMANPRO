import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getAuthSession } from '../../../lib/auth';
import prisma from '@/server/db/prismadb';
import { normalizeCategory } from '@/utils/normalizeCategory';
import {
  getEcommerceDashboardData,
  isEcommerceRetailCategory,
} from '@/lib/admin-dashboard-service';
import { getSchoolDashboardStats, getPrincipalDashboardData } from '@/lib/school/schoolService';
import { getEventDashboardData } from '@/lib/events/dashboardData';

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
import CompanyPortfolioDashboardClient from '@/components/admin/CompanyPortfolioDashboardClient';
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
import StaffRoleDashboard from '@/components/admin/StaffRoleDashboard';
import { requireAdminPage } from '@/lib/rbac/adminPageGuard';
import { seesOwnOnly } from '@/lib/fitness/access';
import { getAuthorizedStores, hasAnyPermission, resolveAuthorizationContext } from '@/lib/rbac';
import { resolveAuthorizedCompany } from '@/lib/auth/tenantScope';
import LogisticsDashboard from '@/components/admin/LogisticsDashboard';
import { getLogisticsControlCentreData } from '@/lib/logistics/dashboardService';
import BarbershopDashboardClient from '@/components/admin/BarbershopDashboardClient';
import PropertyManagementDashboardClient from '@/components/admin/PropertyManagementDashboardClient';
import DrycleaningDashboardClient from '@/components/admin/DrycleaningDashboardClient';
import SecurityDashboardClient from '@/components/admin/SecurityDashboardClient';
import AurumCommoditiesDashboardClient from '@/components/admin/AurumCommoditiesDashboardClient';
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
  getStudentDashboardData,
  getParentDashboardData,
  getEducatorDashboardData,
} from '@/lib/multi-vertical-dashboard-service';

// zod for runtime validation
import { z } from 'zod';
import StoreDriverDashboard from '@/components/admin/StoreDriverDashboard';
import { findCompanyCached } from '@/lib/company-fetcher';
import { getSaaSDashboardData } from '@/lib/saas/saasDashboardService';
import { resolveVerticalTaxonomy, CanonicalVerticalKey } from '@/lib/vertical-dashboard-resolver';
import StoreLaunchReadinessCard from '@/components/stores/StoreLaunchReadinessCard';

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
  'company portfolio': CompanyPortfolioDashboardClient,
  'public speaking': PublicSpeakingDashboardClient,
  'automotive store': AutomotiveStoreDashboardClient,
  'automotive-2': AutomotiveDashboardClient,
  'car dealership 2': AutomotiveDashboardClient,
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
  'SUPER_ADMIN', 'ADMIN', 'STAFF', 'STAFF_MEMBER', 'MANAGER', 'CASHIER', 'AGENT',
  'STORE_DRIVER', 'RIDER', 'SERVICE_PROVIDER', 'FINANCE', 'FINANCE_OFFICER',
  'EDITOR', 'EDITORIAL_MANAGER', 'WRITER', 'CONTRIBUTOR', 'SOCIAL_MANAGER', 'ANALYST', 'MODERATOR',
  'DOCTOR', 'STUDENT', 'USER', 'EDUCATOR', 'CONSUMER', 'JUNIOR', 'SENIOR',
  'TEACHER', 'LECTURER', 'TUTOR', 'HEAD_TEACHER', 'HEADTEACHER', 'PRINCIPAL', 'HEAD_OF_SCHOOL',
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
    return null;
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
  const { slug } = await params;

  if (!session) redirect('/signin');

  const userRole = session.user?.role?.toUpperCase() || 'ADMIN';

  if (!session?.user?.id || !allowedRoles.includes(userRole)) redirect('/');

  const currentUserId = session.user.id;

  // Company fetch (simulate loading)
  isLoading = true;

  // 4. Cached company fetch using the page strategy
  const company = await findCompanyCached(slug, "page");
  // Before any figures are loaded.
  if (company) await requireAdminPage(company);

  // Normalize ObjectId URLs (e.g. /admin/69d15c062f1867c810687ab7) to canonical company slug
  if (company?.slug && /^[0-9a-fA-F]{24}$/.test(slug) && slug !== company.slug) {
    redirect(`/admin/${company.slug}`);
  }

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

  // A gym trainer's day is their own classes and sessions; the gym's figures are not theirs to see.
  if (company && userRole === 'EDUCATOR') {
    const trainer = await resolveAuthorizationContext(session.user as any, company.id);
    if (trainer.authorized && hasAnyPermission(trainer, ['fitness.coach']) && seesOwnOnly(trainer)) redirect(`/admin/${company.slug}/fitness-trainer-portal`);
  }

  // Dynamic permission-driven Staff Dashboard for non-owner, non-education staff
  if (company && !educationRolesList.includes(userRole) && userRole !== 'STORE_DRIVER') {
    const authCtx = await resolveAuthorizationContext(session.user as any, company.id);
    if (authCtx.authorized && authCtx.isStaff && !authCtx.isCompanyOwner && !authCtx.isSuperAdmin) {
      const staffTaxonomy = resolveVerticalTaxonomy(company, slug, userRole);
      const isSchoolStaffCtx =
        staffTaxonomy.isPhysicalSchoolCategory ||
        staffTaxonomy.educationModel === 'SCHOOL' ||
        staffTaxonomy.educationModel === 'HYBRID';

      const [assignedStores, ordersCount, lowStockCount, customersCount, outstandingFeesCount, libraryBooksCount, studentsCount] = await Promise.all([
        getAuthorizedStores(authCtx),
        !isSchoolStaffCtx && (authCtx.permissionSet.has('orders.view') || authCtx.permissionSet.has('orders.process'))
          ? prisma.customerOrder.count({ where: { companyId: company.id } }).catch(() => undefined)
          : Promise.resolve(undefined),
        !isSchoolStaffCtx && authCtx.permissionSet.has('inventory.view')
          ? prisma.inventoryItem.count({ where: { companyId: company.id, quantity: { lte: 5 } } }).catch(() => undefined)
          : Promise.resolve(undefined),
        !isSchoolStaffCtx && authCtx.permissionSet.has('customers.view')
          ? prisma.client.count({ where: { companyId: company.id } }).catch(() => undefined)
          : Promise.resolve(undefined),
        isSchoolStaffCtx && authCtx.permissionSet.has('finance.view')
          ? prisma.studentFeeRecord.count({ where: { student: { companyId: company.id } } }).catch(() => undefined)
          : Promise.resolve(undefined),
        isSchoolStaffCtx && authCtx.permissionSet.has('inventory.view')
          ? prisma.libraryBook.count({ where: { companyId: company.id } }).catch(() => undefined)
          : Promise.resolve(undefined),
        isSchoolStaffCtx && (authCtx.permissionSet.has('school.view') || authCtx.permissionSet.has('customers.view'))
          ? prisma.student.count({ where: { companyId: company.id } }).catch(() => undefined)
          : Promise.resolve(undefined),
      ]);

      return (
        <StaffRoleDashboard
          slug={company.slug}
          companyName={company.name}
          userName={session.user.name || 'Staff Member'}
          roleName={authCtx.roleName || userRole}
          accessScope={authCtx.accessScope}
          permissions={authCtx.permissions}
          educationModel={isSchoolStaffCtx ? (staffTaxonomy.educationModel || 'SCHOOL') : staffTaxonomy.educationModel}
          assignedStores={assignedStores}
          metrics={{ ordersCount, lowStockCount, customersCount, outstandingFeesCount, libraryBooksCount, studentsCount }}
        />
      );
    }
  }

  try {
    const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);
    const portfolioScope =
      taxonomy.verticalKey === 'company-portfolio'
        ? await resolveAuthorizedCompany(session.user as any, companyId)
        : null;

    if (taxonomy.verticalKey === 'company-portfolio' && (!portfolioScope?.authorized || !portfolioScope.companyId)) {
      redirect('/dashboards');
    }

    const portfolioCompanyId = portfolioScope?.companyId || companyId;
    const categoryKey = taxonomy.categoryKey;

    const isPhysicalSchoolCategory = taxonomy.isPhysicalSchoolCategory;

    const isOnlineCoursesOnly =
      taxonomy.educationModel === 'ONLINE_COURSES' ||
      taxonomy.educationModel === 'TRAINING_INSTITUTE';
    const principalRoles = [
      'PRINCIPAL', 'HEAD_OF_SCHOOL', 'SCHOOL_HEAD', 'HEAD_TEACHER', 'HEADTEACHER',
      'EDUCATIONAL_ADMIN', 'EDUCATIONAL_LEADER', 'EDUCATIONAL_MANAGER',
      'EDUCATIONAL_COORDINATOR', 'EDUCATIONAL_DIRECTOR', 'EDUCATIONAL_SUPERVISOR',
      'EDUCATIONAL_ADMINISTRATOR', 'EDUCATIONAL_OFFICER'
    ];
    const isPrincipalLike =
      principalRoles.includes(userRole) ||
      (isPhysicalSchoolCategory &&
        !isOnlineCoursesOnly &&
        taxonomy.verticalKey !== 'hybrid-education' &&
        ['ADMIN', 'SUPER_ADMIN', 'OWNER'].includes(userRole));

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
        studentDashboardData =
          (await getStudentDashboardData(companyId, currentUserId)) ||
          getFallbackDashboardData('student');
      } catch (err) {
        logError('Student dashboard fetch error', err);
        studentDashboardData = getFallbackDashboardData('student');
      }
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
      try {
        parentDashboardData =
          (await getParentDashboardData(companyId, currentUserId)) ||
          getFallbackDashboardData('parent');
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Parent dashboard fetch error');
        parentDashboardData = getFallbackDashboardData('parent');
      }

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
        let principalDashboardData: any = null;
        let principalError: string | null = null;
        try {
          const authCtx = company
            ? await resolveAuthorizationContext(session.user as any, company.id).catch(() => null)
            : null;
          const includeFinance =
            !authCtx ||
            authCtx.isSuperAdmin ||
            authCtx.isCompanyOwner ||
            authCtx.permissionSet.has('finance.view') ||
            authCtx.permissionSet.has('school.manage') ||
            ['ADMIN', 'PRINCIPAL', 'HEAD_TEACHER', 'HEADTEACHER', 'HEAD_OF_SCHOOL', 'SCHOOL_HEAD', 'ACCOUNTANT', 'FINANCE'].includes(userRole);

          principalDashboardData = await getPrincipalDashboardData(companyId, slug, {
            includeFinance,
          });
        } catch (err) {
          logError('Critical failure fetching Principal dashboard', err);
          principalError = 'Unable to load live school dashboard metrics. Please try refreshing.';
        }

        return (
          <PrincipalDashboard
            data={principalDashboardData}
            adminSlug={slug}
            initialError={principalError}
          />
        );
      } else {
        if (
          taxonomy.educationModel === 'ONLINE_COURSES' ||
          taxonomy.educationModel === 'TRAINING_INSTITUTE'
        ) {
          const instructorData = await getOnlineInstructorDashboardData(companyId, currentUserId, await resolveAuthorizationContext(session.user as any, companyId).catch(() => null));
          return (
            <OnlineInstructorDashboard
              slug={slug}
              companyId={companyId}
              companyName={company?.name || undefined}
              data={instructorData}
            />
          );
        }

        // Tutor Dashboard
        let tutorDashboardData: any;
        try {
          tutorDashboardData =
            (await getEducatorDashboardData(companyId, currentUserId)) ||
            getFallbackDashboardData('tutor');
        } catch (err) {
          logError('Tutor dashboard fetch error', err);
          tutorDashboardData = getFallbackDashboardData('tutor');
        }

        if (taxonomy.educationModel === 'HYBRID') {
          const lmsInstructorData = await getOnlineInstructorDashboardData(companyId, currentUserId, await resolveAuthorizationContext(session.user as any, companyId).catch(() => null));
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
      'automotive-2': AutomotiveDashboardClient,
      'automotive-store': AutomotiveStoreDashboardClient,
      'travel-tourism': TravelDashboardClient,
      'fitness-wellness': FitnessDashboardClient,
      'booking': BookingAppointmentsDashboard,
      'barbershop': BarbershopDashboardClient,
      'salon-spa': BarbershopDashboardClient,
      'drycleaning': DrycleaningDashboardClient,
      'portfolio-personal-branding': PortfolioDashboardClient,
      'company-portfolio': CompanyPortfolioDashboardClient,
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
        verticalKey: taxonomy.verticalKey,
        isCommoditiesMode: taxonomy.isCommoditiesDesk,
        isLastMileDelivery: taxonomy.isLastMileDelivery,
      };

      const loaderMap = new Map<React.ComponentType<any>, () => Promise<any>>([
        [
          CompanyPortfolioDashboardClient,
          async () => {
            const [
              projects,
              planningProjects,
              ongoingProjects,
              completedProjects,
              archivedProjects,
              publicProjects,
              milestones,
              completedMilestones,
              galleries,
              galleryItems,
              servicesCount,
              categoriesCount,
              totalInquiries,
              newInquiries,
              website,
              recentProjects,
              recentMilestones,
              recentInquiries,
            ] = await Promise.all([
              prisma.project.count({ where: { companyId: portfolioCompanyId } }),
              prisma.project.count({ where: { companyId: portfolioCompanyId, status: 'PLANNING' } }),
              prisma.project.count({ where: { companyId: portfolioCompanyId, status: 'ONGOING' } }),
              prisma.project.count({ where: { companyId: portfolioCompanyId, status: 'COMPLETED' } }),
              prisma.project.count({ where: { companyId: portfolioCompanyId, status: 'ARCHIVED' } }),
              prisma.project.count({ where: { companyId: portfolioCompanyId, isPublic: true } }),
              prisma.projectMilestone.count({ where: { companyId: portfolioCompanyId } }),
              prisma.projectMilestone.count({ where: { companyId: portfolioCompanyId, status: 'COMPLETED' } }),
              prisma.gallery.count({ where: { companyId: portfolioCompanyId } }),
              prisma.galleryItem.count({ where: { gallery: { companyId: portfolioCompanyId } } }),
              prisma.marketplaceListings.count({ where: { companyId: portfolioCompanyId, status: 'ACTIVE' } }),
              prisma.storeCategory.count({ where: { companyId: portfolioCompanyId } }),
              prisma.inquiry.count({ where: { companyId: portfolioCompanyId } }).catch(() => 0),
              prisma.inquiry.count({ where: { companyId: portfolioCompanyId, status: 'New' } }).catch(() => 0),
              prisma.website.findUnique({
                where: { companyId: portfolioCompanyId },
                select: { status: true, publishedAt: true, updatedAt: true },
              }),
              prisma.project.findMany({
                where: { companyId: portfolioCompanyId },
                take: 5,
                orderBy: { updatedAt: 'desc' },
                select: {
                  id: true,
                  name: true,
                  status: true,
                  category: true,
                  isPublic: true,
                  updatedAt: true,
                  _count: { select: { milestones: true } },
                },
              }),
              prisma.projectMilestone.findMany({
                where: { companyId: portfolioCompanyId },
                take: 5,
                orderBy: { updatedAt: 'desc' },
                select: {
                  id: true,
                  projectId: true,
                  title: true,
                  status: true,
                  progress: true,
                  dueDate: true,
                  updatedAt: true,
                  project: { select: { name: true } },
                },
              }),
              prisma.inquiry
                .findMany({
                  where: { companyId: portfolioCompanyId },
                  take: 5,
                  orderBy: { receivedAt: 'desc' },
                  select: {
                    id: true,
                    clientName: true,
                    clientEmail: true,
                    propertyName: true,
                    status: true,
                    receivedAt: true,
                  },
                })
                .catch(() => []),
            ]);

            return {
              metrics: {
                projects,
                planningProjects,
                ongoingProjects,
                completedProjects,
                archivedProjects,
                publicProjects,
                milestones,
                completedMilestones,
                galleries,
                galleryItems,
                servicesCount,
                categoriesCount,
                totalInquiries,
                newInquiries,
              },
              websiteStatus: website
                ? {
                    status: website.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT',
                    publishedAt: website.publishedAt ? website.publishedAt.toISOString() : null,
                    updatedAt: website.updatedAt.toISOString(),
                  }
                : null,
              recentProjects: recentProjects.map((project: any) => ({
                id: project.id,
                name: project.name,
                status: project.status,
                category: project.category,
                isPublic: Boolean(project.isPublic),
                milestoneCount: project._count.milestones,
                updatedAt: project.updatedAt.toISOString(),
              })),
              recentInquiries: recentInquiries.map((inq: any) => ({
                id: inq.id,
                clientName: inq.clientName,
                clientEmail: inq.clientEmail,
                subject: inq.propertyName || null,
                status: inq.status,
                receivedAt: inq.receivedAt.toISOString(),
              })),
              recentMilestones: recentMilestones.map((m) => ({
                id: m.id,
                projectId: m.projectId,
                projectName: m.project.name,
                title: m.title,
                status: m.status,
                progress: m.progress,
                dueDate: m.dueDate ? m.dueDate.toISOString() : null,
                updatedAt: m.updatedAt.toISOString(),
              })),
              companyTagline: company?.tagline || null,
            };
          },
        ],
        [BarbershopDashboardClient, () => getBarbershopDashboardData(companyId)],
        [PropertyManagementDashboardClient, async () => getPropertyManagementDashboardData(companyId, await resolveAuthorizationContext(session.user as any, companyId))],
        [DrycleaningDashboardClient, () => getDrycleaningDashboardData(companyId)],
        [SecurityDashboardClient, () => getSecurityServicesDashboardData(companyId)],
        [AurumCommoditiesDashboardClient, () => getAurumCommoditiesDashboardData(companyId)],
        [AutomotiveStoreDashboardClient, () => getAutomotiveStoreDashboardData(companyId)],
        [PublicSpeakingDashboardClient, () => getPublicSpeakingDashboardData(companyId)],
        [ExecutiveCoachDashboardClient, () => getExecutiveCoachingDashboardData(companyId)],
        [EducationDashboardClient, () => getOnlineCoursesDashboardData(companyId)],
        [
          HybridEducationDashboardClient,
          async () => {
            const [lmsData, schoolData] = await Promise.all([
              getOnlineCoursesDashboardData(companyId),
              getPrincipalDashboardData(companyId, slug, { includeFinance: true }).catch(() => null),
            ]);
            return {
              ...lmsData,
              schoolData,
            };
          },
        ],
        [ServiceProviderDashboard, () => getServiceProviderDashboardData(companyId)],
        [BlogDashboardClient, () => getBlogDashboardData(companyId)],
        [HealthcareDashboardClient, () => getHealthcareDashboardData(companyId)],
        [RestaurantDashboardClient, () => getRestaurantDashboardData(companyId)],
        [RealEstateDashboardClient, async () => getRealEstateDashboardData(companyId, currentUserId, await resolveAuthorizationContext(session.user as any, companyId))],
        [AutomotiveDashboardClient, () => getAutomotiveDashboardData(companyId, currentUserId)],
        [FinanceDashboardClient, () => getFinanceLegalDashboardData(companyId, currentUserId)],
        [
          FitnessDashboardClient,
          async () => {
            const auth = await resolveAuthorizationContext(session.user as any, companyId);
            const data = await getFitnessDashboardData(companyId);
            if (hasAnyPermission(auth, ['services.manage', 'reports.sales', 'finance.view'])) return data;
            return { ...data, hideMoney: true, stats: { ...data.stats, monthlyRevenue: 0, todayRevenue: 0, outstandingBalance: 0 } };
          },
        ],
        [MediaDashboardClient, () => getMediaDashboardData(companyId, currentUserId)],
        [NonprofitDashboardClient, () => getNonprofitDashboardData(companyId, currentUserId)],
        [PortfolioDashboardClient, () => getPortfolioDashboardData(companyId)],
        [TravelDashboardClient, () => getTravelDashboardData(companyId)],
        [BookingAppointmentsDashboard, () => getBookingDashboardData(companyId)],
        [CoachDashboardClient, () => getCoachDashboardData(companyId)],
        [
          LogisticsDashboard,
          () =>
            getLogisticsControlCentreData(
              companyId,
              taxonomy.isLastMileDelivery ? 'delivery' : 'logistics'
            ),
        ],
        [
          EventDashboardClient,
          () => getEventDashboardData(companyId, "30d"),
        ],
        [
          SaaSDashboardClient,
          () => getSaaSDashboardData(companyId, '30d'),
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
            dashboardCategoryData =
              SelectedDashboardComponent === CompanyPortfolioDashboardClient
                ? { loadError: 'Portfolio information could not be loaded. Please try again later.' }
                : null;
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
      const readinessSnapshot = {
        name: company?.name ?? '',
        slug: company?.slug ?? slug,
        category: company?.category ?? '',
        variant: company?.variant ?? '',
        tagline: company?.tagline ?? '',
        description: company?.description ?? '',
        logoUrl: company?.logoUrl ?? '',
        contactEmail: company?.contactEmail ?? '',
        contactPhone: company?.contactPhone ?? '',
        address: company?.address ?? '',
        SEO: (company as any)?.SEO ?? null,
        PaymentSettings: (company as any)?.PaymentSettings ?? null,
        policies: Array.isArray((company as any)?.policies) ? (company as any).policies : [],
        socialLinks: Array.isArray((company as any)?.socialLinks) ? (company as any).socialLinks : [],
        addresses: Array.isArray((company as any)?.addresses) ? (company as any).addresses : [],
      };

      let activeTrialEndsAt: string | null = null;
      let isTrialingStore = false;
      try {
        const trialSub = await prisma.subscriptionCompany.findFirst({
          where: {
            companyId,
            status: 'TRIALING',
          },
          orderBy: { createdAt: 'desc' },
          select: { trialEndsAt: true, renewalDate: true, status: true },
        });
        if (trialSub) {
          const endDate = trialSub.trialEndsAt || trialSub.renewalDate;
          if (endDate && new Date(endDate) > new Date()) {
            isTrialingStore = true;
            activeTrialEndsAt = new Date(endDate).toISOString();
          }
        }
      } catch {}

      return (
        <div className="space-y-4">
          <div className="px-4 sm:px-6 pt-4">
            <StoreLaunchReadinessCard
              store={readinessSnapshot}
              compact
              isTrialing={isTrialingStore}
              trialEndsAt={activeTrialEndsAt}
            />
          </div>
          <Suspense fallback={<LoadingDashboard />}>
            <DashboardStream />
          </Suspense>
        </div>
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