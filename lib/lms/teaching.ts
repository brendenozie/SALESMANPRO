/**
 * lib/lms/teaching.ts
 *
 * What an academy's instructors may change. The admin course APIs are shared with schools, so every check here first
 * asks whether the company is an online academy; a school's teachers keep exactly the rights they had.
 */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import type { AuthorizationContext } from "@/lib/rbac";
import { isCourseBusiness } from "./courseBusiness";
import { courseScope, isInstructorOnly, isOnSale, LmsError } from "./access";

async function isAcademy(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { slug: true, name: true, category: true, variant: true, educationModel: true } });
  return isCourseBusiness(company);
}

/** Limits a course list to an instructor's own, or null when they may see them all. */
export async function scopedCourses(auth: AuthorizationContext | null | undefined, companyId: string): Promise<Prisma.CourseWhereInput | null> {
  return isInstructorOnly(auth) && (await isAcademy(companyId)) ? await courseScope(auth, companyId) : null;
}

/** Why this person may not make this change, or null when they may. */
export async function courseWriteRefusal(auth: AuthorizationContext | null | undefined, companyId: string, courseId: string | null, change: Record<string, any>): Promise<{ message: string; status: number } | null> {
  if (!isInstructorOnly(auth) || !(await isAcademy(companyId))) return null;
  if (courseId) {
    const course = await prisma.course.findFirst({ where: { AND: [{ id: courseId, companyId }, await courseScope(auth, companyId)] }, select: { status: true, price: true, CourseEducatorAssignment: { select: { educatorId: true } } } });
    if (!course) return { message: "Course not found", status: 404 };
    if (change.delete) return { message: "Ask an academy admin to delete this course.", status: 403 };
    if (change.status !== undefined && isOnSale(change.status) && !isOnSale(course.status)) return { message: "Submit the course for review. An academy admin publishes it.", status: 403 };
    if (change.price !== undefined && Number(change.price) !== Number(course.price ?? 0)) return { message: "Ask an academy admin to change the price.", status: 403 };
    const teachers = course.CourseEducatorAssignment.map((a) => a.educatorId).sort().join();
    if (change.educatorIds != null && [...change.educatorIds].sort().join() !== teachers) return { message: "Ask an academy admin to change who teaches this course.", status: 403 };
  } else if (isOnSale(change.status)) {
    return { message: "Submit the course for review. An academy admin publishes it.", status: 403 };
  }
  return null;
}

/** The instructor's own record, for an instructor creating a course in an academy. */
export async function ownTeacherRecord(auth: AuthorizationContext | null | undefined, companyId: string): Promise<string | null> {
  if (!isInstructorOnly(auth) || !(await isAcademy(companyId))) return null;
  return (await prisma.educator.findFirst({ where: { userId: auth!.userId }, select: { id: true } }))?.id || null;
}

/**
 * The instructor a question thread or an assessment is recorded under. With none on the course that is the owner, and
 * never the person asking: an instructor record gives its holder staff access to the academy.
 */
export async function teacherRecord(companyId: string, courseId: string): Promise<string> {
  const teaching = await prisma.courseEducatorAssignment.findFirst({ where: { courseId }, select: { educatorId: true } });
  if (teaching) return teaching.educatorId;
  const owner = await prisma.company.findUnique({ where: { id: companyId }, select: { userId: true } });
  if (!owner?.userId) throw new LmsError("This course has no instructor yet. Assign one first.", 409);
  const own = await prisma.educator.findFirst({ where: { userId: owner.userId }, select: { id: true } });
  if (own) return own.id;
  return (await prisma.educator.create({ data: { companyId, userId: owner.userId, loginCode: Math.floor(100000 + Math.random() * 900000).toString() }, select: { id: true } })).id;
}
