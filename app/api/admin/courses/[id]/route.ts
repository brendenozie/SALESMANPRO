import { writableFields } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { Prisma } from "@prisma/client";
import { courseWriteRefusal } from "@/lib/lms/teaching";
import { cleanCourseInfo } from "@/lib/lms/courseInfo";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { formatResponse } from "@/lib/formatResponse";
import { verifyAuth } from "@/lib/verifyAuth";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
type HandlerContext = { params: { id: string }; user?: any };

// Unified Selector to ensure consistent, lean data fetching
const COURSE_SELECT = {
  id: true,
  title: true,
  description: true,
  imageUrl: true,
  credits: true,
  code: true,
  rating: true,
  price: true,
  status: true,
  courseType: true,
  isPublicStorefront: true,
  duration: true,
  publicInfo: true,
  companyId: true,
  departmentId: true,
  createdAt: true,
  updatedAt: true,
  department: { select: { name: true } },
  academicLevels: { 
    select: { academicLevel: { select: { id: true, name: true, sortOrder: true } } } 
  },
  CourseEducatorAssignment: {
    select: {
      roleInCourse: true,
      educator: { select: { id: true, user: { select: { name: true, email: true } } } },
    },
  },
  _count: { select: { enrollments: true, CourseMaterial: true } },
};

// Unified Data Mapper
const mapCourseResponse = (course: any) => ({
  ...course,
  departmentName: course.department?.name || "N/A",
  totalLessons: course._count.CourseMaterial,
  studentsEnrolled: course._count.enrollments,
  academicLevels: course.academicLevels
    .map((al: any) => al.academicLevel)
    .filter(Boolean)
    .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((lvl: any) => ({ id: lvl.id, name: lvl.name })),
  educators: course.CourseEducatorAssignment.map((a: any) => ({
    id: a.educator.id,
    name: a.educator.user?.name || "N/A",
    email: a.educator.user?.email || "N/A",
    roleInCourse: a.roleInCourse,
  })),
  department: undefined, // Cleanup
  CourseEducatorAssignment: undefined,
  _count: undefined,
});


export const GET = withApiHandler(async (req, context: any) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const resolvedParams = await Promise.resolve(context.params);
  const courseId = resolvedParams?.id;
  if (!isValidObjectId(courseId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: COURSE_SELECT,
  });

  if (!course) return formatResponse(false, null, "Course not found", 404);

  const scope = await resolveAuthorizedCompany(auth.user, course.companyId);
  if (!scope.authorized) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }

  const cacheKey = buildTenantCacheKey(course.companyId, "courses", { courseId });
  try {
    await cacheSet(cacheKey, mapCourseResponse(course), 60);
  } catch (e) {}

  return formatResponse(true, mapCourseResponse(course), null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { id: "course", departmentId: "department", courseId: "course", academicLevelIds: "academicLevel", educatorIds: "educator", academicLevelId: "academicLevel", educatorId: "educator" } });


export const PATCH = withApiHandler(async (req, context: any) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const resolvedParams = await Promise.resolve(context.params);
  const oldId = resolvedParams?.id;
  if (!isValidObjectId(oldId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const existingCourse = await prisma.course.findUnique({
    where: { id: oldId },
    select: { id: true, companyId: true },
  });
  if (!existingCourse) {
    return formatResponse(false, null, "Course not found", 404);
  }
  const scope = await resolveAuthorizedCompany(auth.user, existingCourse.companyId);
  if (!scope.authorized) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { academicLevelIds, educatorIds, id: updatedId, companyId: _ignoredCompanyId, ...data } = body;
  const targetCourseId = oldId;
  const refusal = await courseWriteRefusal(context.authContext, existingCourse.companyId, oldId, body);
  if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
  if (data.price !== undefined && !(Number(data.price) >= 0)) return formatResponse(false, null, "Price must be zero or more.", 400);
  if (data.publicInfo !== undefined) data.publicInfo = cleanCourseInfo(data.publicInfo);

  if (data.price !== undefined) {
    data.price = Number(data.price);
  }
  if (data.isPublicStorefront !== undefined) {
    data.isPublicStorefront = Boolean(data.isPublicStorefront);
  }

  try {
    const updatedCourse = await prisma.$transaction(async (tx) => {
      // 1. Handle Many-to-Many Syncing (Atomic Delete/Create)
      if (academicLevelIds) {
        await tx.courseAcademicLevel.deleteMany({ where: { courseId: oldId } });
        await tx.courseAcademicLevel.createMany({
          data: academicLevelIds.map((levelId: string) => ({ courseId: targetCourseId, academicLevelId: levelId })),
        });
      }

      if (educatorIds) {
        await tx.courseEducatorAssignment.deleteMany({ where: { courseId: oldId } });
        await tx.courseEducatorAssignment.createMany({
          data: educatorIds.map((educatorId: string) => ({ courseId: targetCourseId, educatorId })),
        });
      }

      // 2. Update Main Course Data & Return Final Shape in one go
      return await tx.course.update({
        where: { id: targetCourseId },
        data:{
          ...writableFields("course", data, ["departmentId"]),
        },
        select: COURSE_SELECT,
      });
    });

      try {
        await revalidateCompanyCache(existingCourse.companyId);
        await cacheDel(`tenant:${existingCourse.companyId}:courses:*`);
        await cacheDel(`admin:courses:*`);
      } catch (e) {}

    return formatResponse(true, mapCourseResponse(updatedCourse), null, 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') return formatResponse(false, null, "Course code must be unique", 400);
      if (error.code === 'P2025') return formatResponse(false, null, "Course not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "course", departmentId: "department", courseId: "course", academicLevelIds: "academicLevel", educatorIds: "educator", academicLevelId: "academicLevel", educatorId: "educator" } });


export const DELETE = withApiHandler(async (req, context: any) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  try {
    const resolvedParams = await Promise.resolve(context.params);
    const courseId = resolvedParams?.id;
    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const existingCourse = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, companyId: true },
    });
    if (!existingCourse) {
      return formatResponse(false, null, "Course not found", 404);
    }
    const scope = await resolveAuthorizedCompany(auth.user, existingCourse.companyId);
    if (!scope.authorized) {
      return formatResponse(false, null, scope.error || "Forbidden", scope.status);
    }

    const refusal = await courseWriteRefusal(context.authContext, existingCourse.companyId, courseId, { delete: true });
    if (refusal) return formatResponse(false, null, refusal.message, refusal.status);

    await prisma.$transaction(async (tx) => {
      await tx.courseAcademicLevel.deleteMany({ where: { courseId } });
      await tx.courseEducatorAssignment.deleteMany({ where: { courseId } });
      await tx.course.delete({ where: { id: courseId } });
    });
    
    try {
      await revalidateCompanyCache(existingCourse.companyId);
      await cacheDel(`tenant:${existingCourse.companyId}:courses:*`);
      await cacheDel(`admin:courses:*`);
    } catch (e) {}
    
    return formatResponse(true, null, "Course deleted", 200);
  } catch (error) {
    return formatResponse(false, null, "Course not found or has active dependencies", 404);
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "course", departmentId: "department", courseId: "course", academicLevelIds: "academicLevel", educatorIds: "educator", academicLevelId: "academicLevel", educatorId: "educator" } });


//   if (!course) throw new Error("Course not found");

//   const academicLevels = course.academicLevels
//     .map((a) => a.academicLevel)
//     .filter(Boolean)
//     .sort((a, b) => (a?.sortOrder || 0) - (b?.sortOrder || 0))
//     .map((lvl) => ({ id: lvl!.id, name: lvl!.name }));

//   const educators = course.CourseEducatorAssignment.map((assignment) => ({
//     id: assignment.educator.id,
//     name: assignment.educator.user?.name || "N/A",
//     email: assignment.educator.user?.email || "N/A",
//     roleInCourse: assignment.roleInCourse || null,
//   }));

//     return NextResponse.json(
//                               {
//                                 id: course.id,
//                                 title: course.title,
//                                 description: course.description,
//                                 imageUrl: course.imageUrl,
//                                 credits: course.credits,
//                                 code: course.code,
//                                 rating: course.rating,
//                                 totalLessons: course._count.CourseMaterial,
//                                 studentsEnrolled: course._count.enrollments,
//                                 companyId: course.companyId,
//                                 departmentId: course.departmentId,