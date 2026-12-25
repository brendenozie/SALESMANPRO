/**
 * lib/lms/access.ts
 *
 * Who may do what in an online academy. Every /api/lms route and course page asks here.
 *
 * - The company always comes from the course, never from the request.
 * - Staff are people with a school permission in *that* company. A role held in another business counts for nothing.
 * - Instructors work with the courses they are assigned to, and with courses nobody is assigned to yet.
 * - Learners need an active enrolment or a granted benefit. Free published courses are open to everyone signed in.
 */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { hasAnyPermission, resolveAuthorizationContext, type AuthorizationContext, type PermissionId } from "@/lib/rbac";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";


export const LMS_MODELS = ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"] as const;
export const LMS_VIEW: PermissionId[] = ["school.view", "school.manage"];
export const LMS_MANAGE: PermissionId[] = ["school.manage"];
export const LMS_MONEY: PermissionId[] = ["finance.view", "finance.transactions"];

/** Statuses in which a course can be bought. Gyms call a programme on sale "active". */
export const ON_SALE = ["PUBLISHED", "ACTIVE"] as const;
export const ACTIVE_ENROLMENT = ["ENROLLED", "IN_PROGRESS", "COMPLETED"] as const;
export const isOnSale = (status: unknown) => (ON_SALE as readonly string[]).includes(String(status));
export const isActiveEnrolment = (status: unknown) => (ACTIVE_ENROLMENT as readonly string[]).includes(String(status));

const INSTRUCTOR_ROLES = new Set(["EDUCATOR", "TEACHER", "TUTOR", "LECTURER"]);

export class LmsError extends Error {
  constructor(message: string, public status = 400, public data: unknown = null) {
    super(message);
  }
}

/** Whether online-course rules apply to a company's courses at all. */
export async function usesLms(companyId: string): Promise<boolean> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { slug: true, name: true, category: true, variant: true, educationModel: true },
  });
  if (!company) return false;
  const model = company.educationModel || resolveVerticalTaxonomy(company as any, company.slug).educationModel;
  return (LMS_MODELS as readonly string[]).includes(String(model));
}

/** The person's staff rights in this company, or null when they are a customer, a learner or a stranger. */
export async function staffAccess(user: any, companyId: string, permissions: PermissionId[] = LMS_VIEW): Promise<AuthorizationContext | null> {
  if (!user?.id) return null;
  const scope = await resolveAuthorizedCompany(user, companyId);
  if (!scope.authorized || scope.companyId !== companyId) return null;
  const auth = await resolveAuthorizationContext(user, companyId);
  if (!auth.authorized || auth.isCustomer) return null;
  return auth.isSuperAdmin || auth.isCompanyOwner || hasAnyPermission(auth, permissions) ? auth : null;
}

/** Teaches, but does not run the academy: may not publish, price or delete courses, or see other instructors' learners. */
export const isInstructorOnly = (auth: AuthorizationContext | null | undefined) =>
  Boolean(auth && !auth.isSuperAdmin && !auth.isCompanyOwner && (INSTRUCTOR_ROLES.has(String(auth.userRole).toUpperCase()) || auth.accessScope === "OWN_RECORDS"));

/**
 * Added to course queries. Empty for people who run the academy.
 * The ids are read first because MongoDB cannot answer "has no instructor" inside another record's filter.
 */
export async function courseScope(auth: AuthorizationContext | null | undefined, companyId: string): Promise<Prisma.CourseWhereInput> {
  if (!isInstructorOnly(auth)) return {};
  const courses = await prisma.course.findMany({ where: { companyId }, select: { id: true } });
  const assigned = await prisma.courseEducatorAssignment.findMany({ where: { courseId: { in: courses.map((c) => c.id) } }, select: { courseId: true, educator: { select: { userId: true } } } });
  const taught = new Set(assigned.map((a) => a.courseId));
  const mine = new Set(assigned.filter((a) => a.educator?.userId === auth!.userId).map((a) => a.courseId));
  return { id: { in: courses.map((c) => c.id).filter((id) => mine.has(id) || !taught.has(id)) } };
}

/** The course, for someone who works on it. Refuses with 404 when it is not theirs. */
export async function staffCourse(auth: AuthorizationContext | null | undefined, companyId: string, courseId: unknown) {
  if (!isValidObjectId(courseId as string)) throw new LmsError("Valid courseId is required", 400);
  const course = await prisma.course.findFirst({
    where: { AND: [{ id: String(courseId), companyId }, await courseScope(auth, companyId)] },
    select: { id: true, title: true, status: true, price: true, companyId: true },
  });
  if (!course) throw new LmsError("Course not found", 404);
  return course;
}

export interface CourseAccess {
  course: { id: string; title: string; status: string; price: number | null; companyId: string };
  enrollment: Prisma.CourseEnrollmentGetPayload<{}> | null;
  staff: AuthorizationContext | null;
  /** May open every lesson. */
  full: boolean;
}

/** A person's own enrolment. Payments made before they had a learner record are kept on their customer record. */
export async function findEnrolment(userId: string, courseId: string) {
  const consumer = await prisma.consumer.findFirst({ where: { userId }, select: { id: true } });
  const rows = await prisma.courseEnrollment.findMany({
    where: { courseId, OR: [{ userId }, { student: { is: { userId } } }, ...(consumer ? [{ consumerId: consumer.id }] : [])] },
    orderBy: { enrolledAt: "desc" },
    take: 20,
  });
  return rows.find((r) => isActiveEnrolment(r.status)) || rows[0] || null;
}

/** What a signed-in person may do with a course. The company is the course's own. */
export async function courseAccess(user: any, courseId: unknown): Promise<CourseAccess> {
  if (!user?.id) throw new LmsError("Please sign in", 401);
  if (!isValidObjectId(courseId as string)) throw new LmsError("Valid courseId is required", 400);
  const course = await prisma.course.findUnique({
    where: { id: String(courseId) },
    select: { id: true, title: true, status: true, price: true, companyId: true },
  });
  if (!course) throw new LmsError("Course not found", 404);
  const [enrollment, staff, benefit] = await Promise.all([
    findEnrolment(user.id, course.id),
    staffAccess(user, course.companyId),
    prisma.benefitEntitlement.findFirst({
      where: { userId: user.id, resourceId: course.id, resourceType: { in: ["COURSE", "CLASS"] }, status: { in: ["ACTIVE", "COMPLETED"] } },
      select: { expiresAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const enrolled = isActiveEnrolment(enrollment?.status);
  const granted = Boolean(benefit && (!benefit.expiresAt || benefit.expiresAt > new Date()));
  const free = Number(course.price ?? 0) <= 0 && isOnSale(course.status);
  // A draft or withdrawn course stays invisible, except to staff and to people already on it.
  if (!staff && !enrolled && !granted && !isOnSale(course.status)) throw new LmsError("Course not found", 404);
  return { course, enrollment, staff, full: Boolean(staff) || enrolled || granted || free };
}

/** Like `courseAccess`, but refuses people who have not enrolled. */
export async function requireCourseAccess(user: any, courseId: unknown): Promise<CourseAccess> {
  const access = await courseAccess(user, courseId);
  if (!access.full) throw new LmsError("Enrol in this course first.", 403);
  return access;
}

/**
 * The lessons a learner sees. Once an academy publishes any lesson of a course, the unpublished ones are hidden.
 * Courses in which no lesson was ever marked keep showing all of them, as they always did.
 */
export function visibleModules<L extends { isPublished: boolean }, M extends { lessons: L[] }>(modules: M[], staff = false): M[] {
  if (staff || !modules.some((m) => m.lessons.some((l) => l.isPublished))) return modules;
  return modules.map((m) => ({ ...m, lessons: m.lessons.filter((l) => l.isPublished) })).filter((m) => m.lessons.length > 0);
}

export async function visibleLessonIds(courseId: string): Promise<string[]> {
  const modules = await prisma.module.findMany({ where: { courseId }, select: { lessons: { select: { id: true, isPublished: true } } } });
  return visibleModules(modules).flatMap((m) => m.lessons.map((l) => l.id));
}

export const dripDaysOf = (objectives: string[] | null | undefined) => {
  const tag = (objectives || []).find((o) => o.startsWith("__dripDays:"));
  return tag ? Math.max(0, Number(tag.replace("__dripDays:", "")) || 0) : 0;
};
