import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { Prisma } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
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


export const GET = withApiHandler(async (_req, { params }) => {
  
  const cacheKey = buildTenantCacheKey(params.id, "courses", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const course = await prisma.course.findUnique({
    where: { id: params.id },
    select: COURSE_SELECT,
  });

  if (!course) return formatResponse(false, null, "Course not found", 404);

  try {
      await cacheSet(cacheKey, mapCourseResponse(course), 60);
  } catch (e) {}

  return formatResponse(true, mapCourseResponse(course), null, 200);
});


export const PATCH = withApiHandler(async (req, context: any) => {
  const companyId = context.companyId || context.user?.companyId;
  const oldId = context.params?.id;
    if (!isValidObjectId(oldId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { academicLevelIds, educatorIds, id: updatedId, ...data } = body;
  const targetCourseId = updatedId || oldId;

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
          ...data,
        },
        select: COURSE_SELECT,
      });
    });

      try {
        await cacheDel(`tenant:${updatedId}:courses:*`);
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
});


export const DELETE = withApiHandler(async (_req, context: any) => {
  try {
    const courseId = context.params?.id;
    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    await prisma.$transaction(async (tx) => {
      await tx.courseAcademicLevel.deleteMany({ where: { courseId } });
      await tx.courseEducatorAssignment.deleteMany({ where: { courseId } });
      await tx.course.delete({ where: { id: courseId } });
    });
    
    try {
      await cacheDel(`tenant:${params.id}:courses:*`);
      await cacheDel(`admin:courses:*`);
    } catch (e) {}
    
    return formatResponse(true, null, "Course deleted", 200);
  } catch (error) {
    return formatResponse(false, null, "Course not found or has active dependencies", 404);
  }
});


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