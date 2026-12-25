import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// // app/api/courses/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";
import { courseWriteRefusal, ownTeacherRecord, scopedCourses } from "@/lib/lms/teaching";
import { cleanCourseInfo } from "@/lib/lms/courseInfo";
import { revalidateCompanyCache } from "@/lib/company-fetcher";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// --- Shared Constants for Consistency ---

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
    select: { academicLevel: { select: { id: true, name: true, sortOrder: true } } },
  },
  CourseEducatorAssignment: {
    select: {
      roleInCourse: true,
      educator: {
        select: {
          id: true,
          user: { select: { name: true, email: true } },
        },
      },
    },
  },
  modules: {
    select: {
      _count: { select: { lessons: true } },
    },
  },
  _count: { select: { enrollments: true, CourseMaterial: true } },
};

const mapCourse = (course: any) => {
  const moduleLessonsCount = Array.isArray(course.modules)
    ? course.modules.reduce((sum: number, m: any) => sum + Number(m._count?.lessons || 0), 0)
    : 0;
  return {
    ...course,
    departmentName: course.department?.name || "N/A",
    totalLessons: moduleLessonsCount > 0 ? moduleLessonsCount : (course._count?.CourseMaterial || 0),
    studentsEnrolled: course._count?.enrollments || 0,
    academicLevels: (course.academicLevels || [])
      .map((al: any) => al.academicLevel)
      .filter(Boolean)
      .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((lvl: any) => ({ id: lvl.id, name: lvl.name })),
    educators: (course.CourseEducatorAssignment || []).map((a: any) => ({
      id: a.educator.id,
      name: a.educator.user?.name || "N/A",
      email: a.educator.user?.email || "N/A",
      roleInCourse: a.roleInCourse,
    })),
    // Clean up nested objects
    department: undefined,
    CourseEducatorAssignment: undefined,
    modules: undefined,
    _count: undefined,
  };
};


export const GET = withApiHandler(async (request: Request, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  // An academy's instructors see the courses they teach. Schools are not affected.
  const mine = await scopedCourses(context.authContext, companyId);
  const cacheKey = buildTenantCacheKey(companyId, "courses", mine ? { teacher: context.user.id } : {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const courses = await prisma.course.findMany({
    where: mine ? { AND: [{ companyId }, mine] } : { companyId },
    select: COURSE_SELECT,
    take: 200,
    orderBy: { title: "asc" },
  });

  try {
      await cacheSet(cacheKey, courses.map(mapCourse), 60);
  } catch (e) {}

  return formatResponse(true, courses.map(mapCourse), null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { departmentId: "department", academicLevelIds: "academicLevel", educatorIds: "educator", academicLevelId: "academicLevel", educatorId: "educator" } });


// Scoped to context.companyId
export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, description, imageUrl, code, credits, rating, price, status, courseType, isPublicStorefront, departmentId, companyId: requestedCompanyId, academicLevelIds, educatorIds } = body;

  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  const refusal = await courseWriteRefusal(context.authContext, companyId, null, body);
  if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
  if (price !== undefined && !(Number(price) >= 0)) return formatResponse(false, null, "Price must be zero or more.", 400);
  const teacherId = educatorIds?.length ? null : await ownTeacherRecord(context.authContext, companyId);

  if (!title || !code) {
    return formatResponse(false, null, "Title and Code are required.", 400);
  }

  try {
    const newCourse = await prisma.course.create({
      data: {
        title,
        description,
        imageUrl,
        code,
        credits,
        rating,
        ...(price !== undefined ? { price: Number(price) } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(courseType !== undefined ? { courseType } : {}),
        ...(isPublicStorefront !== undefined ? { isPublicStorefront: Boolean(isPublicStorefront) } : {}),
        ...(body.duration !== undefined ? { duration: String(body.duration || "").slice(0, 100) || null } : {}),
        ...(body.publicInfo !== undefined ? { publicInfo: cleanCourseInfo(body.publicInfo) as any } : {}),
        companyId,
        departmentId,
        // Atomic relationship creation
        academicLevels: academicLevelIds ? {
          create: academicLevelIds.map((id: string) => ({ academicLevelId: id }))
        } : undefined,
        // Whoever creates a course teaches it until someone else is chosen.
        CourseEducatorAssignment: educatorIds?.length || teacherId ? {
          create: (educatorIds?.length ? educatorIds : [teacherId]).map((id: string) => ({ educatorId: id }))
        } : undefined,
      },
      select: COURSE_SELECT,
    });

    
    try {
      await revalidateCompanyCache(companyId);
      await cacheDel(`tenant:${companyId}:courses:*`);
      await cacheDel(`admin:courses:*`);
    } catch (e) {}
    return formatResponse(true, mapCourse(newCourse), "Course created successfully", 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      // P2002: Unique constraint (usually 'code')
      if (error.code === 'P2002') return formatResponse(false, null, "Course code already exists.", 400);
      // P2025: Relation not found (invalid department/educator/level ID)
      if (error.code === 'P2025' || error.code === 'P2003') {
        return formatResponse(false, null, "One or more related IDs (Department, Educator, Level) are invalid.", 409);
      }
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { departmentId: "department", academicLevelIds: "academicLevel", educatorIds: "educator", academicLevelId: "academicLevel", educatorId: "educator" } });


//   const response = courses.map((course) => {
//     const totalLessons = course._count.CourseMaterial;
//     const studentsEnrolled = course._count.enrollments;

//     const academicLevels = course.academicLevels
//       .map((assignment) => assignment.academicLevel)
//       .filter(Boolean)
//       .sort((a, b) => (a?.sortOrder || 0) - (b?.sortOrder || 0))
//       .map((level) => ({ id: level!.id, name: level!.name }));

//     const educators = course.CourseEducatorAssignment.map((assignment) => ({
//       id: assignment.educator.id,
//       name: assignment.educator.user?.name || "N/A",
//       email: assignment.educator.user?.email || "N/A",
//       roleInCourse: assignment.roleInCourse || null,
//     }));

//     return {
//       id: course.id,
//       title: course.title,
//       description: course.description,
//       imageUrl: course.imageUrl,
//       credits: course.credits,
//       code: course.code,
//       rating: course.rating,
//       totalLessons,
//       studentsEnrolled,
//       companyId: course.companyId,
//       departmentId: course.departmentId,
//       departmentName: course.department?.name || "N/A",